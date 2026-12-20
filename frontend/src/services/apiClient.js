import { ApiError } from './ApiError';
import { clearAccessToken, getAccessToken } from './jwtSession';

const baseUrl = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api').replace(/\/+$/, '');

const messages = {
  400: 'Dữ liệu không hợp lệ. Vui lòng kiểm tra lại.',
  401: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.',
  403: 'Bạn không có quyền thực hiện thao tác này.',
  404: 'Không tìm thấy dữ liệu yêu cầu.',
  409: 'Dữ liệu vừa thay đổi hoặc đã tồn tại. Vui lòng kiểm tra lại.',
  500: 'Máy chủ gặp lỗi. Vui lòng thử lại.',
  503: 'Dịch vụ đang tạm thời không khả dụng.',
};

export function apiQuery(path, query = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    if (Array.isArray(value)) value.forEach((item) => params.append(key, item));
    else params.append(key, value);
  }
  return params.size ? `${path}?${params}` : path;
}

/** Request a JSON endpoint using a path relative to the configured API base URL. */
export async function apiRequest(path, { body, headers, auth = false, signal, timeoutMs = 12000, includeHeaders = false, ...options } = {}) {
  const requestHeaders = new Headers(headers);
  requestHeaders.set('Accept', 'application/json');
  if (body !== undefined) requestHeaders.set('Content-Type', 'application/json');
  const token = auth ? getAccessToken() : null;
  if (token) requestHeaders.set('Authorization', `Bearer ${token}`);
  const deadline = AbortSignal.timeout(timeoutMs);
  const requestSignal = signal ? AbortSignal.any([signal, deadline]) : deadline;

  try {
    const response = await fetch(`${baseUrl}/${path.replace(/^\/+/, '')}`, {
      ...options,
      headers: requestHeaders,
      signal: requestSignal,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (response.status === 401 && token) clearAccessToken(token);
    if (response.status === 204) return undefined;
    const result = await response.json().catch(() => null);
    if (!response.ok) {
      throw new ApiError(result?.code ?? `HTTP_${response.status}`, result?.message ?? messages[response.status] ?? `Yêu cầu thất bại (HTTP ${response.status}).`, result?.fieldErrors, response.status);
    }
    if (result === null) throw new ApiError('INVALID_RESPONSE', 'Phản hồi từ máy chủ không hợp lệ.', undefined, response.status);
    return includeHeaders ? { data: result, headers: response.headers } : result;
  } catch (error) {
    if (signal?.aborted) throw new ApiError('REQUEST_ABORTED', 'Yêu cầu đã được hủy.');
    if (deadline.aborted) throw new ApiError('TIMEOUT', 'Máy chủ phản hồi quá lâu. Vui lòng thử lại.');
    if (error instanceof ApiError) throw error;
    throw new ApiError('NETWORK_ERROR', 'Không thể kết nối máy chủ. Vui lòng kiểm tra kết nối và thử lại.');
  }
}
