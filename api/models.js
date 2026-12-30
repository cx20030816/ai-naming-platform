const { listModels } = require('../lib/models');

/** 供前端拉取可用模型列表（含是否已配好密钥） */
module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.statusCode = 200;
  res.end(JSON.stringify({ models: listModels() }));
};
