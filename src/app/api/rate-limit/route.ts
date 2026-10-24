export async function GET() {
  return new Response(
    JSON.stringify({
      remaining: 999,
      limit: 999,
      isExceeded: false,
    }),
    {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "X-RateLimit-Remaining": "999",
        "X-RateLimit-Limit": "999",
      },
    }
  );
}
