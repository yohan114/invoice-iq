import { pdf } from 'pdf-to-img';

const PORT = 3002;

console.log(`PDF Converter Service starting on port ${PORT}...`);

async function handleRequest(request: Request): Promise<Response> {
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;
    
    if (!file) {
      return new Response(JSON.stringify({ error: 'No file provided' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    console.log(`Converting PDF: ${file.name}, size: ${file.size} bytes`);
    
    // Convert File to Buffer
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    
    // Convert PDF to images
    const pages = await pdf(buffer, { scale: 2 });
    const images: string[] = [];
    let pageNum = 0;
    
    for await (const page of pages) {
      pageNum++;
      const base64 = page.toString('base64');
      images.push(`data:image/png;base64,${base64}`);
      console.log(`Converted page ${pageNum}`);
    }
    
    console.log(`Total pages converted: ${images.length}`);
    
    return new Response(JSON.stringify({
      success: true,
      pageCount: images.length,
      images: images
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
    
  } catch (error) {
    console.error('PDF conversion error:', error);
    return new Response(JSON.stringify({ 
      error: 'Failed to convert PDF',
      details: String(error)
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}

// Start the server
const server = Bun.serve({
  port: PORT,
  async fetch(request) {
    // Handle CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
        }
      });
    }
    
    const response = await handleRequest(request);
    response.headers.set('Access-Control-Allow-Origin', '*');
    return response;
  }
});

console.log(`PDF Converter Service running on http://localhost:${PORT}`);
