# AI 起名平台（Vercel 无服务器 + Supabase）

多模型切换（豆包 / DeepSeek / 通义千问 / Kimi）+ SSE 流式输出 + Supabase 历史入库。

## 线上地址

- 生产环境：https://ai-naming-platform-seven.vercel.app
- Vercel 项目：`cx20030816/ai-naming-platform`
- 已配置的环境变量（Production）：`SUPABASE_URL`、`SUPABASE_ANON_KEY`、`DOUBAO_API_KEY`、`DOUBAO_MODEL`
- 重新发布：`vercel deploy --prod`

## 目录结构

```
ai-naming-platform/
├── api/
│   ├── name.js         # 起名主接口：curl 等价的 fetch 调用 + SSE 转发 + 入库
│   ├── history.js      # 历史记录查询（GET）
│   └── models.js       # 模型清单（供前端下拉框）
├── lib/
│   ├── models.js       # modelConfigMap：四家平台配置集中一处
│   └── supabase.js     # Supabase 客户端（惰性创建，未配置时降级）
├── sql/
│   └── schema.sql      # 建表 SQL（在 Supabase SQL Editor 执行）
├── index.html          # 单页前端：需求输入、模型下拉、流式输出、历史列表
├── dev-server.js       # 本地预览服务器（不需要登录 Vercel）
├── .env.example        # 密钥模板
└── package.json
```

## 本地运行

1. 安装依赖

```bash
npm install
```

2. 复制 `.env.example` 为 `.env`，填入密钥：

```
SUPABASE_URL=https://xxxx.supabase.co
SUPABASE_ANON_KEY=eyJhbGciOi...
DOUBAO_API_KEY=xxxxxxxx
```

3. 启动

```bash
npm run dev          # http://localhost:3000
# 或者装了 Vercel CLI：npm run vercel-dev
```

## 部署到 Vercel

1. 确认 `.env` 在 `.gitignore` 里，不会被提交。
2. 推送代码到 GitHub 的 `main` 分支。
3. Vercel → Add New Project → 导入该仓库 → 在 Environment Variables 里补上
   `SUPABASE_URL`、`SUPABASE_ANON_KEY`、`DOUBAO_API_KEY`（其余模型的密钥按需加）。
4. Deploy，拿到公网域名。

## 关键实现说明

- **一套代码适配四家模型**：四家都提供 OpenAI 兼容网关，请求路径统一为
  `{baseURL}/chat/completions`，鉴权头统一 `Authorization: Bearer <key>`，
  返回的 SSE 分片都是 `data: {"choices":[{"delta":{"content":"..."}}]}`，
  所以后端只写一段 `fetch`，循环读 `modelConfigMap` 即可。
- **流式转发**：后端把上游分片解析后重新包装成 `data: {"type":"delta","content":"..."}`，
  前端用 `fetch + ReadableStream` 边读边渲染，实现“一个字一个字往外蹦”。
- **边生成边落库**：文本累积完成后一次性 `insert` 到 `name_history`，
  入库失败只提示、不影响用户看到结果。
- **密钥安全**：全部走环境变量，`.env` 已被 `.gitignore` 排除。

## 已知坑

1. 火山方舟的 OpenAI 兼容地址是 `https://ark.cn-beijing.volces.com/api/v3`，
   网上流传的 `/api/v1` 会 404。
2. 通义千问必须用 `compatible-mode/v1` 前缀，普通 DashScope 地址不兼容 OpenAI 协议。
3. 豆包新模型（如 `doubao-seed-2-1-lite-260915`）默认开启思考模式，
   起名这类短输出场景建议传 `thinking: { type: "disabled" }`，否则会先吐一大段思维链。
4. 国内网络访问 `*.vercel.app` 会被阻断（TLS SNI 被重置），
   需要自己绑一个已经备案的域名（CNAME 到 `cname.vercel-dns.com`）才能直接打开。
