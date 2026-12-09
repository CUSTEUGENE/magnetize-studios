// Serves the public Supabase settings to the browser as a tiny script.
// Only the URL and the anon (public) key are sent. Never put the service-role key here.
module.exports = (req, res) => {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const key = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
  const cfg = url && key ? { supabaseUrl: url, supabaseAnonKey: key } : {};
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300');
  res.end(`window.MZ_CONFIG=${JSON.stringify(cfg)};`);
};
