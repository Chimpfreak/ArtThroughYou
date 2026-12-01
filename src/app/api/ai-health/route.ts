import { NextResponse } from 'next/server';
import { checkImageProviderHealth } from '@/lib/image-provider';

export const runtime = 'nodejs';
export const maxDuration = 15;

export async function GET() {
  const health = await checkImageProviderHealth();
  return NextResponse.json(health, { headers: { 'Cache-Control': 'no-store' } });
}
