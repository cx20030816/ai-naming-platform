/**
 * 模型配置表 modelConfigMap
 * 四家平台都提供 OpenAI 兼容网关，接口路径、鉴权头、SSE 分片格式一致，
 * 所以只需要一张配置表 + 一段公共 fetch 代码，就能切换任意模型。
 */
const modelConfigMap = {
  doubao: {
    label: '豆包（火山方舟）',
    // 注意：火山方舟的 OpenAI 兼容网关是 /api/v3，不是 /api/v1
    baseURL: 'https://ark.cn-beijing.volces.com/api/v3',
    apiKeyEnv: 'DOUBAO_API_KEY',
    model: process.env.DOUBAO_MODEL || 'doubao-seed-2-1-lite-260915',
    // 豆包带思考模式，起名场景关掉它，避免先吐一长串思维链
    extraBody: { thinking: { type: 'disabled' } }
  },
  deepseek: {
    label: 'DeepSeek',
    baseURL: 'https://api.deepseek.com/v1',
    apiKeyEnv: 'DEEPSEEK_API_KEY',
    model: 'deepseek-chat'
  },
  qwen: {
    label: '通义千问',
    // 必须用 compatible-mode 地址，普通 dashscope 地址不兼容 OpenAI 协议
    baseURL: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    apiKeyEnv: 'DASHSCOPE_API_KEY',
    model: 'qwen-plus'
  },
  kimi: {
    label: 'Kimi（月之暗面）',
    baseURL: 'https://api.moonshot.cn/v1',
    apiKeyEnv: 'MOONSHOT_API_KEY',
    model: 'moonshot-v1-8k'
  }
};

/** 返回给前端用的模型清单（只暴露 id、名称、是否已配置密钥） */
function listModels() {
  return Object.entries(modelConfigMap).map(([id, cfg]) => ({
    id,
    label: cfg.label,
    model: cfg.model,
    ready: Boolean(process.env[cfg.apiKeyEnv])
  }));
}

/** 取某个模型的完整配置，同时解析出密钥 */
function resolveModel(id) {
  const cfg = modelConfigMap[id];
  if (!cfg) {
    return null;
  }
  const apiKey = process.env[cfg.apiKeyEnv];
  if (!apiKey) {
    return { cfg, apiKey: '', missingEnv: cfg.apiKeyEnv };
  }
  return { cfg, apiKey };
}

module.exports = { modelConfigMap, listModels, resolveModel };
