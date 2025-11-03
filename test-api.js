const http = require('http');

const PORT = process.env.PORT || 5000;
const HOST = process.env.HOST || 'localhost';

function validateKey(key) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify({ key });
    
    const options = {
      hostname: HOST,
      port: PORT,
      path: '/api/validate',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': data.length
      }
    };
    
    const req = http.request(options, (res) => {
      let body = '';
      
      res.on('data', (chunk) => {
        body += chunk;
      });
      
      res.on('end', () => {
        try {
          const response = JSON.parse(body);
          resolve(response);
        } catch (error) {
          reject(error);
        }
      });
    });
    
    req.on('error', (error) => {
      reject(error);
    });
    
    req.write(data);
    req.end();
  });
}

async function main() {
  const testKey = process.argv[2];
  
  if (!testKey) {
    console.log('Usage: node test-api.js <api-key>');
    console.log('\nExample: node test-api.js your-api-key-here');
    process.exit(1);
  }
  
  console.log(`Testing API key: ${testKey}\n`);
  
  try {
    const result = await validateKey(testKey);
    console.log('Response:', JSON.stringify(result, null, 2));
    
    if (result.valid) {
      console.log('\nStatus: Key is VALID');
    } else {
      console.log(`\nStatus: Key is INVALID (Reason: ${result.reason})`);
    }
  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
}

main();
