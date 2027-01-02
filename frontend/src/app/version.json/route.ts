/** The version now on the server; open apps compare it with their own. */
export function GET() {
  return Response.json({ version: process.env.NEXT_PUBLIC_APP_VERSION });
}
