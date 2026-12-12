import { API_URL } from './config';

function errorMessage(body, status) {
  const detail = body?.detail;
  return typeof detail === 'string' ? detail : detail?.message ?? `Erreur ${status}`;
}

async function getJson(path) {
  const response = await fetch(`${API_URL}${path}`);
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(errorMessage(body, response.status));
  return body;
}

export const getOptions = () => getJson('/claims/options');
export const getHealth = () => getJson('/health');

// ---- Handler space (api/review.py). When the API does not have these routes yet,
// the calls fail and the app falls back to the history stored on the phone.
export function listClaims(filters = {}) {
  const query = Object.entries(filters)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  return getJson(`/claims${query ? `?${query}` : ''}`);
}

export const getClaim = (claimId) => getJson(`/claims/${encodeURIComponent(claimId)}`);

export const photoUrl = (claimId, number) =>
  `${API_URL}/claims/${encodeURIComponent(claimId)}/photos/${number}`;

export async function reviewClaim(claimId, decision, note) {
  const response = await fetch(`${API_URL}/claims/${encodeURIComponent(claimId)}/review`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ decision, note }),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(errorMessage(body, response.status));
  return body;
}

// Saved claim (claim.json) -> the item format used by the screens.
export function fromRecord(record) {
  return {
    id: record.claim_id,
    date: record.created_at,
    policyId: record.policy_id,
    text: record.text,
    language: record.language,
    photos: (record.photos ?? []).map((_, i) => photoUrl(record.claim_id, i + 1)),
    analysis: record.analysis,
    review: record.review
      ? { decision: record.review.decision, note: record.review.note, date: record.review.reviewed_at }
      : null,
    server: true,
  };
}

// Upload multipart via XMLHttpRequest: Expo's fetch does not accept
// React Native file parts ({ uri, name, type }), XHR does.
export function uploadClaim({ photos, policyId, text, language }) {
  const form = new FormData();
  photos.forEach((photo, i) => {
    form.append('photos', {
      uri: photo.uri,
      name: photo.fileName ?? `photo_${i + 1}.jpg`,
      type: photo.mimeType ?? 'image/jpeg',
    });
  });
  form.append('policy_id', policyId);
  form.append('text', text);
  form.append('language', language);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_URL}/claims/upload`);
    xhr.timeout = 180000; // 3 min: the pipeline can be slow on CPU
    xhr.onload = () => {
      let body = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        // not JSON
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(body);
      else reject(new Error(errorMessage(body, xhr.status)));
    };
    xhr.onerror = () => reject(new Error("Connexion à l'API impossible."));
    xhr.ontimeout = () => reject(new Error('Délai dépassé : analyse trop longue.'));
    xhr.send(form);
  });
}
