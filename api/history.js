const { getSupabase, TABLE } = require('../lib/supabase');

/** 读取最近的起名历史，用于页面下方的历史列表 */
module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  const sb = getSupabase();
  if (!sb) {
    res.statusCode = 200;
    res.end(JSON.stringify({ items: [], note: '未配置 Supabase，历史记录不可用' }));
    return;
  }

  const limit = Math.min(Number(req.query && req.query.limit) || 20, 50);
  const { data, error } = await sb
    .from(TABLE)
    .select('id,user_requirement,name_result,model_name,created_at')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    res.statusCode = 500;
    res.end(JSON.stringify({ items: [], error: error.message }));
    return;
  }

  res.statusCode = 200;
  res.end(JSON.stringify({ items: data || [] }));
};
