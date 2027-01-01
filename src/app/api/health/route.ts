import { NextResponse } from 'next/server';

// Endpoint i brendshem per Docker healthcheck (bllokohet jashte nga gatewayC /api/ -> 404)
export async function GET() {
  return NextResponse.json({ status: 'ok', service: 'frontendC' });
}
