import { NextResponse } from 'next/server';
import { getValidAccessToken } from '@/lib/session';

function resolveSocketUrl(): string {
  const apiUrl =
    process.env.NEXT_PUBLIC_API_URL ??
    process.env.BACKEND_API_URL ??
    'http://localhost:3001/api/v1';
  try {
    return new URL(apiUrl).origin;
  } catch {
    return 'http://localhost:3001';
  }
}

export async function GET(): Promise<NextResponse> {
  const accessToken = await getValidAccessToken();
  if (!accessToken) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  return NextResponse.json(
    {
      accessToken,
      socketUrl: resolveSocketUrl(),
    },
    {
      headers: {
        'Cache-Control': 'no-store, max-age=0',
      },
    },
  );
}
