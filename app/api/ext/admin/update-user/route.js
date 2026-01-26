import { kv } from '@vercel/kv';
import { NextResponse } from 'next/server';

async function logEvent(ev){
  try{
    const item = { ...ev, at: Date.now() };
    await kv.lpush('awad:ext:events', JSON.stringify(item));
    await kv.ltrim('awad:ext:events', 0, 1999);
  }catch(e){}
}

export const runtime = 'nodejs';

const USER_KEY = (email) => `awad:ext:user:${String(email || '').toLowerCase()}`;
const USERS_SET = 'awad:ext:users';
const LAST_SEEN_KEY = (email) => `awad:ext:lastSeen:${String(email || '').toLowerCase()}`;

function isAdmin(req){
  return req.cookies.get('awad_admin_auth')?.value === '1';
}

export async function POST(req){
  try{
    if(!isAdmin(req)) return NextResponse.json({ error:'Forbidden' }, { status:403 });

    const body = await req.json();
    const currentEmail = String(body.currentEmail || body.email || '').trim().toLowerCase();
    const nextEmail = String(body.newEmail || body.email || '').trim().toLowerCase();
    const name = String(body.name || '').trim();
    const active = (body.active === undefined) ? undefined : Boolean(body.active);

    if(!currentEmail) return NextResponse.json({ error:'Missing currentEmail' }, { status:400 });
    if(!nextEmail) return NextResponse.json({ error:'Missing email' }, { status:400 });

    const curKey = USER_KEY(currentEmail);
    const user = await kv.get(curKey);
    if(!user) return NextResponse.json({ error:'User not found' }, { status:404 });

    // If email changes, ensure no collision
    if(nextEmail !== currentEmail){
      const exists = await kv.get(USER_KEY(nextEmail));
      if(exists) return NextResponse.json({ error:'Email already exists' }, { status:409 });
    }

    const updated = {
      ...user,
      email: nextEmail,
      name: name || user.name || nextEmail
    };
    if(active !== undefined) updated.active = active;

    // persist
    if(nextEmail === currentEmail){
      await kv.set(curKey, updated);
    }else{
      // move user record
      await kv.set(USER_KEY(nextEmail), updated);
      await kv.del(curKey);

      // move lastSeen record if exists
      const ls = await kv.get(LAST_SEEN_KEY(currentEmail));
      if(ls !== null && ls !== undefined){
        await kv.set(LAST_SEEN_KEY(nextEmail), ls);
      }
      await kv.del(LAST_SEEN_KEY(currentEmail));

      // update set membership
      await kv.srem(USERS_SET, currentEmail);
      await kv.sadd(USERS_SET, nextEmail);
    }

    await logEvent({
      type: 'update_user',
      actor: 'admin',
      target: updated.email,
      details: { from: currentEmail, to: nextEmail, active: updated.active !== false }
    });

    return NextResponse.json({ ok:true, user:{ email: updated.email, name: updated.name, active: updated.active !== false } });
  }catch(e){
    return NextResponse.json({ error:String(e?.message||e) }, { status:500 });
  }
}
