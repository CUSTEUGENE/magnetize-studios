// Serves the public Supabase settings to the browser as a tiny script.
// Only the URL and the anon (public) key are sent. Never put the service-role key here.
module.exports = (req, res) => {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const key = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
  const ts = /^[0-9A-Za-z_-]{10,100}$/.test(process.env.TURNSTILE_SITE_KEY || '') ? process.env.TURNSTILE_SITE_KEY : '';
  const cfg = url && key ? { supabaseUrl: url, supabaseAnonKey: key, ...(ts ? { turnstileSiteKey: ts } : {}) } : {};
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  // Changes only when settings change, which needs a redeploy (and a redeploy clears this cache).
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=86400, stale-while-revalidate=604800');
  res.end(`window.MZ_CONFIG=${JSON.stringify(cfg)};`);
};
