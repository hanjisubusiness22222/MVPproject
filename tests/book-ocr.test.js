import test from 'node:test';
import assert from 'node:assert/strict';
import handler, {
  validateImagePayload,
  parseBooksFromModelReply
} from '../api/book-ocr.js';

function createMockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    ended: false,
    setHeader(key, value) {
      this.headers[key] = value;
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    end() {
      this.ended = true;
      return this;
    }
  };
}

test('validateImagePayload는 정상적인 이미지 Data URL만 허용한다', () => {
  assert.equal(validateImagePayload('data:image/jpeg;base64,aGVsbG8=').isValid, true);
  assert.equal(validateImagePayload('data:image/png;base64,aGVsbG8=').isValid, true);
  assert.equal(validateImagePayload('data:text/plain;base64,aGVsbG8=').isValid, false);
  assert.equal(validateImagePayload('').isValid, false);
  assert.equal(validateImagePayload(null).isValid, false);
});

test('parseBooksFromModelReply는 <think> 태그와 코드펜스가 섞인 응답에서도 저자·제목을 정확히 추출한다', () => {
  const sample = `<think>표지를 분석합니다.</think>\n\`\`\`json\n{"books":[{"author":"한강 지음","title":"소년이 온다"},{"author":"김초엽","title":"우리가 빛의 속도로 갈 수 없다면"}]}\n\`\`\``;
  const books = parseBooksFromModelReply(sample);
  assert.equal(books.length, 2);
  assert.deepEqual(books[0], { author: '한강', title: '소년이 온다' });
  assert.deepEqual(books[1], { author: '김초엽', title: '우리가 빛의 속도로 갈 수 없다면' });
});

test('OPTIONS 프리플라이트 및 허용된 Origin(hanjisubusiness22222.github.io) CORS 헤더를 정상 처리한다', async () => {
  const req = {
    method: 'OPTIONS',
    headers: { origin: 'https://hanjisubusiness22222.github.io' }
  };
  const res = createMockRes();
  await handler(req, res);

  assert.equal(res.statusCode, 204);
  assert.equal(res.ended, true);
  assert.equal(res.headers['Access-Control-Allow-Origin'], 'https://hanjisubusiness22222.github.io');
});

test('허용되지 않은 외부 Origin에서의 POST 요청은 403으로 차단한다', async () => {
  const req = {
    method: 'POST',
    headers: { origin: 'https://evil-attacker.example.com' },
    body: { imageDataUrl: 'data:image/jpeg;base64,aGVsbG8=' }
  };
  const res = createMockRes();
  await handler(req, res);

  assert.equal(res.statusCode, 403);
  assert.equal(res.body.status, 'error');
});

test('Open HASA 비전 모델 응답으로부터 도서 목록 JSON을 200으로 반환한다', async () => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.HASA_API_KEY;

  try {
    process.env.HASA_API_KEY = 'mock-hasa-key';
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      async json() {
        return {
          choices: [
            {
              message: {
                content: '{"books":[{"author":"유발 하라리","title":"사피엔스"}]}'
              }
            }
          ]
        };
      }
    });

    const req = {
      method: 'POST',
      headers: { origin: 'https://hanjisubusiness22222.github.io' },
      body: { imageDataUrl: 'data:image/jpeg;base64,aGVsbG8=' }
    };
    const res = createMockRes();
    await handler(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.status, 'success');
    assert.deepEqual(res.body.books, [{ author: '유발 하라리', title: '사피엔스' }]);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.HASA_API_KEY;
    else process.env.HASA_API_KEY = originalKey;
  }
});
