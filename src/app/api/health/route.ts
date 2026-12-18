import { connectDb } from '@/lib/db';
import { connection } from 'next/server';

// Used by the Docker healthcheck and uptime monitors. Public on purpose; it reveals nothing but up/down.
export async function GET() {
   await connection();
   try {
      const db = await connectDb();
      await db.connection.db?.admin().ping();

      return Response.json({ ok: true });
   } catch {
      return Response.json({ ok: false }, { status: 503 });
   }
}
