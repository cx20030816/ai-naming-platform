const { createClient } = require('@supabase/supabase-js');

let client = null;

/**
 * 惰性创建 Supabase 客户端：
 * 没配置环境变量时返回 null，页面仍能正常起名，只是不写历史记录。
 */
function getSupabase() {
  if (client) {
    return client;
  }
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  if (!url || !key) {
    return null;
  }
  client = createClient(url, key);
  return client;
}

const TABLE = 'name_history';

module.exports = { getSupabase, TABLE };
