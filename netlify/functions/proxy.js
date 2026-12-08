exports.handler = async function(event, context) {
  const firebaseBase = process.env.FIREBASE_URL;
  if (!firebaseBase) {
    return { statusCode: 500, body: JSON.stringify({ error: 'FIREBASE_URL not set' }) };
  }

  // путь после /db/
  let path = event.path.replace(/^\/\.netlify\/functions\/proxy/, '');
  if (!path.startsWith('/')) path = '/' + path;
  const query = event.queryStringParameters
    ? '?' + new URLSearchParams(event.queryStringParameters).toString()
    : '';
  const targetUrl = `${firebaseBase}${path}.json${query}`;

  try {
    const fbRes = await fetch(targetUrl, {
      method: event.httpMethod,
      headers: { 'Content-Type': 'application/json' },
      body: event.httpMethod !== 'GET' ? event.body : undefined,
    });
    const text = await fbRes.text();
    return {
      statusCode: fbRes.status,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-cache',
      },
      body: text,
    };
  } catch (e) {
    return { statusCode: 502, body: JSON.stringify({ error: String(e) }) };
  }
};
