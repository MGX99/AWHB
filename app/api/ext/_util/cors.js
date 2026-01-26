import { NextResponse } from 'next/server';

export function corsHeaders(req){
  const origin = req.headers.get('origin') || '*';
  // We are using Bearer tokens, no cookies, so '*' is fine.
  // If you want to lock it down, replace '*' with your extension ID origin(s).
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    // Avoid any CDN caching for auth-protected API responses
    'Cache-Control': 'no-store',
  };
}

export function withCors(req, res){
  const headers = corsHeaders(req);
  for(const [k,v] of Object.entries(headers)) res.headers.set(k, v);
  return res;
}

export function corsOptions(req){
  return new NextResponse(null, { status: 204, headers: corsHeaders(req) });
}
