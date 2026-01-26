import { NextResponse } from 'next/server';

export async function POST(req) {
  const { user, pass } = await req.json().catch(() => ({}));

  if (!process.env.ADMIN_USER || !process.env.ADMIN_PASS) {
    return NextResponse.json(
      { error: 'ADMIN_USER / ADMIN_PASS not set on server' },
      { status: 500 }
    );
  }

  if (user !== process.env.ADMIN_USER || pass !== process.env.ADMIN_PASS) {
    return NextResponse.json({ error: 'Wrong username or password' }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set('awad_admin_auth', '1', {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 30
  });
  return res;
}
