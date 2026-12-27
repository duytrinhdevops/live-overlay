'use strict';

// Only return our own messages: connector errors can contain URLs, headers or API keys.
function classifyConnectionError(error) {
    const names = [error?.name, error?.constructor?.name, error?.cause?.name, error?.cause?.constructor?.name].join(' ');
    const status = Number(error?.statusCode || error?.response?.statusCode || error?.cause?.response?.statusCode);
    const detail = [error?.message, error?.reason, error?.cause?.message].join(' ');
    if (/UserOfflineError/.test(names) || /not live|offline|live has ended/i.test(detail)) {
        return { code: 'offline', retry: false, message: 'Tài khoản chưa LIVE hoặc phiên LIVE đã kết thúc. Kiểm tra username rồi kết nối lại.' };
    }
    if (status === 429 || /SignatureRateLimitError/.test(names) || /rate.?limit|quota/i.test(detail)) {
        return { code: 'quota', retry: false, message: 'TikTok hoặc dịch vụ ký kết nối đang giới hạn lượt truy cập. Kiểm tra quota rồi thử lại sau.' };
    }
    if (status === 401 || status === 403 || /AuthenticatedWebSocketConnectionError|PremiumFeatureError/.test(names) || /unauthori|forbidden|api.?key|authenticat/i.test(detail)) {
        return { code: 'auth', retry: false, message: 'Kết nối bị từ chối. Kiểm tra quyền truy cập và EULER_API_KEY trong .env nếu dịch vụ ký yêu cầu.' };
    }
    if (/SignAPIError|SignatureMissingTokensError|InvalidUniqueIdError|SchemaDecodeError|InvalidSchemaNameError/.test(names)) {
        return { code: 'configuration', retry: false, message: 'Không thể ký hoặc khởi tạo kết nối TikTok. Kiểm tra cấu hình signing và phiên bản connector trước khi thử lại.' };
    }
    return { code: 'network', retry: true, message: 'Chưa kết nối được TikTok. Kiểm tra mạng; máy chủ sẽ tự thử lại.' };
}

module.exports = { classifyConnectionError };
