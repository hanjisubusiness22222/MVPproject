export const OPEN_HASA_API_URL = 'https://open.hasa.re.kr/v1/chat/completions';
export const VISION_MODELS = ['qwen3-vl-32b', 'qwen2.5-vl-72b', 'gemma-4-31b'];
export const MAX_IMAGE_CHARS = 2_200_000;
export const PER_MODEL_TIMEOUT_MS = 22_000;

export const config = {
  maxDuration: 30
};

export const ALLOWED_ORIGINS = new Set([
  'https://hanjisubusiness22222.github.io',
  'https://mv-pproject.vercel.app',
  'http://localhost:5173',
  'http://localhost:3000',
  'http://127.0.0.1:5500',
  'http://localhost:5500'
]);

export const BOOK_OCR_PROMPT = `당신은 독서모임 도서 표지·책등 인식 전문가입니다.
첨부된 사진 속에 보이는 모든 책(1권 또는 여러 권)의 '저자'와 '책제목'을 정확히 추출하세요.

[추출 규칙]
1. 출판사명, 옮긴이(번역가), '지음/저/글/그림', 베스트셀러 띠지 문구, 광고 카피는 제외하고 순수 '저자명'과 '책 본제목'만 적으세요.
2. 저자명을 표지에서 전혀 읽을 수 없는 경우에만 author를 "저자 미상"으로 적으세요.
3. 사진에 책이 없거나 글씨를 전혀 식별할 수 없으면 books를 빈 배열([])로 반환하세요.
4. 설명 없이 반드시 아래 JSON 형식으로만 출력하세요:
{"books":[{"author":"한강","title":"소년이 온다"}]}`;

export function applyCorsHeaders(req, res) {
  const origin = req.headers?.origin || '';
  if (ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  } else if (!origin) {
    res.setHeader('Access-Control-Allow-Origin', 'https://hanjisubusiness22222.github.io');
  }
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

export function validateImagePayload(imageDataUrl) {
  if (!imageDataUrl || typeof imageDataUrl !== 'string') {
    return { isValid: false, error: '책 사진 데이터가 전달되지 않았습니다.' };
  }
  const trimmed = imageDataUrl.trim();
  if (trimmed.length > MAX_IMAGE_CHARS) {
    return { isValid: false, error: '이미지 용량이 너무 큽니다. 더 작은 사진으로 다시 시도해 주세요.' };
  }
  const dataUrlRegex = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=\s]+$/i;
  if (!dataUrlRegex.test(trimmed)) {
    return { isValid: false, error: '지원되지 않는 이미지 형식입니다. (JPG, PNG, WEBP만 가능)' };
  }
  return { isValid: true, imageDataUrl: trimmed.replace(/\s+/g, '') };
}

export function parseBooksFromModelReply(rawContent) {
  if (!rawContent || typeof rawContent !== 'string') return [];

  // <think>...</think> 추론 태그 및 마크다운 코드블록 제거
  const cleaned = rawContent
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim();

  // 1차: JSON 객체 추출 파싱
  const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]);
      if (Array.isArray(parsed.books)) {
        return parsed.books
          .map((b) => ({
            author: String(b?.author || '저자 미상').replace(/\s*(지음|저자|글)\s*$/g, '').trim() || '저자 미상',
            title: String(b?.title || '').trim()
          }))
          .filter((b) => b.title.length > 0);
      }
    } catch {
      // JSON 파싱 실패 시 줄 단위 폴백으로 진행
    }
  }

  // 2차: "저자 - 책제목" 줄 단위 폴백 파싱
  const lines = cleaned.split(/\r?\n/).map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim()).filter(Boolean);
  const fallbackBooks = [];
  for (const line of lines) {
    const parts = line.split(/\s+-\s+|\s*—\s*|\s*:\s*/);
    if (parts.length >= 2 && parts[0].length <= 30 && parts[1].length <= 80) {
      fallbackBooks.push({
        author: parts[0].trim() || '저자 미상',
        title: parts.slice(1).join(' - ').trim()
      });
    }
  }
  return fallbackBooks;
}

export default async function handler(req, res) {
  applyCorsHeaders(req, res);
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method === 'GET') {
    return res.status(200).json({
      status: 'ok',
      service: 'BookLink Cover OCR Service',
      models: VISION_MODELS
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({
      status: 'error',
      message: '허용되지 않는 요청 방식입니다.'
    });
  }

  const origin = req.headers?.origin || '';
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return res.status(403).json({
      status: 'error',
      message: '허용되지 않은 출처에서의 요청입니다.'
    });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }

  const validation = validateImagePayload(body?.imageDataUrl);
  if (!validation.isValid) {
    return res.status(400).json({
      status: 'error',
      message: validation.error
    });
  }

  const apiKey = process.env.HASA_API_KEY;
  if (!apiKey || typeof apiKey !== 'string' || apiKey.trim() === '') {
    return res.status(500).json({
      status: 'error',
      message: '서버에 Open HASA API 키(HASA_API_KEY)가 설정되어 있지 않습니다.'
    });
  }

  let lastStatus = 500;
  let lastErrorMsg = '도서 표지 인식 모델 응답을 받지 못했습니다.';

  for (const modelName of VISION_MODELS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PER_MODEL_TIMEOUT_MS);

    try {
      const response = await fetch(OPEN_HASA_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey.trim()}`
        },
        body: JSON.stringify({
          model: modelName,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: BOOK_OCR_PROMPT },
                {
                  type: 'image_url',
                  image_url: { url: validation.imageDataUrl }
                }
              ]
            }
          ],
          temperature: 0.1,
          max_tokens: 700
        }),
        signal: controller.signal
      });

      clearTimeout(timer);

      if (response.status === 429) {
        return res.status(429).json({
          status: 'error',
          message: '현재 요청이 많아 일시적으로 한도를 초과했습니다. 잠시 후 다시 시도해 주세요.'
        });
      }

      if (!response.ok) {
        lastStatus = response.status;
        lastErrorMsg = `모델(${modelName}) 응답 오류 (HTTP ${response.status})`;
        continue;
      }

      const data = await response.json();
      const rawReply = data?.choices?.[0]?.message?.content || '';
      const books = parseBooksFromModelReply(rawReply);

      return res.status(200).json({
        status: 'success',
        model: modelName,
        books
      });
    } catch (err) {
      clearTimeout(timer);
      if (err?.name === 'AbortError' || err?.name === 'TimeoutError') {
        lastStatus = 504;
        lastErrorMsg = '사진 분석 시간이 초과되었습니다. 책 표지가 잘 보이도록 다시 찍어 시도해 주세요.';
      } else {
        lastErrorMsg = '도서 표지 분석 중 네트워크 오류가 발생했습니다.';
      }
    }
  }

  return res.status(lastStatus).json({
    status: 'error',
    message: lastErrorMsg
  });
}
