import { NextRequest, NextResponse } from 'next/server';

export function GET(req: NextRequest) {
  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
    req.headers.get('x-real-ip') ||
    req.headers.get('cf-connecting-ip') ||
    '0.0.0.0';

  // Simple base64 hash — not cryptographically secure but good enough for dedup
  const hash = Buffer.from(ip).toString('base64');

  return NextResponse.json({ hash, ip: ip === '0.0.0.0' ? null : ip });
}
