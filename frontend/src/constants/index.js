export const SHIPPING_FEE = 30000;
export const LOW_STOCK_THRESHOLD = 5;
export const REVIEW_MAX_LENGTH = 500;
export const STORE = {
  name: 'ShoeStore',
  slogan: 'Khám phá phong cách qua từng bước chân',
  address: '68 Nguyễn Huệ, Phường Sài Gòn, TP. Hồ Chí Minh',
  hotline: '1900 6868',
  email: 'hotro@shoestore.vn',
  hours: '8:30 – 21:30, Thứ Hai – Chủ Nhật',
};
export const ORDER_STATUS = {
  PENDING: { label: 'Chờ xác nhận', tone: 'warning' },
  CONFIRMED: { label: 'Đã xác nhận', tone: 'info' },
  SHIPPING: { label: 'Đang giao hàng', tone: 'mint' },
  COMPLETED: { label: 'Hoàn thành', tone: 'success' },
  CANCELLED: { label: 'Đã hủy', tone: 'danger' },
};
export const ORDER_STATUS_ORDER = ['PENDING', 'CONFIRMED', 'SHIPPING', 'COMPLETED', 'CANCELLED'];
export const ORDER_FLOW = ['PENDING', 'CONFIRMED', 'SHIPPING', 'COMPLETED'];

/** Allowed forward transitions — mirrors the backend state machine. */
export const ORDER_TRANSITIONS = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['SHIPPING', 'CANCELLED'],
  SHIPPING: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
};

export const ORDER_NEXT_ACTION = {
  PENDING: { next: 'CONFIRMED', label: 'Xác nhận đơn' },
  CONFIRMED: { next: 'SHIPPING', label: 'Bắt đầu giao hàng' },
  SHIPPING: { next: 'COMPLETED', label: 'Xác nhận hoàn thành' },
};

export const PRODUCT_STATUS = {
  ACTIVE: { label: 'Đang bán', tone: 'success' },
  INACTIVE: { label: 'Ngừng bán', tone: 'neutral' },
  DELETED: { label: 'Đã xóa', tone: 'danger' },
};
export const VARIANT_STATUS = {
  ACTIVE: { label: 'Hoạt động', tone: 'success' },
  INACTIVE: { label: 'Ngừng bán', tone: 'neutral' },
};
export const CATEGORY_STATUS = {
  ACTIVE: { label: 'Đang hiển thị', tone: 'success' },
  INACTIVE: { label: 'Đã ẩn', tone: 'neutral' },
};
export const USER_STATUS = {
  ACTIVE: { label: 'Hoạt động', tone: 'success' },
  LOCKED: { label: 'Đã khóa', tone: 'danger' },
};
export const REVIEW_STATUS = {
  VISIBLE: { label: 'Hiển thị', tone: 'success' },
  HIDDEN: { label: 'Đã ẩn', tone: 'warning' },
  DELETED: { label: 'Đã xóa', tone: 'danger' },
};

export const GENDER_LABEL = {
  MALE: 'Nam',
  FEMALE: 'Nữ',
  UNISEX: 'Unisex',
};

export const EU_SIZES = [35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46];

/** Display swatches for variant colour names. Two values render a split swatch. */
export const COLOR_SWATCH = {
  Trắng: ['#F7F6F2'],
  Đen: ['#232625'],
  Kem: ['#EDE4D3'],
  'Trắng xanh lá': ['#F7F6F2', '#2F6B4A'],
  'Trắng hồng': ['#F7F6F2', '#E8A9AB'],
  'Trắng xám': ['#F7F6F2', '#A5A9A7'],
  'Xanh navy': ['#2B3A5C'],
  Xám: ['#A3A6A4'],
  'Hồng nhạt': ['#F1CBC5'],
  'Đen mint': ['#232625', '#9FDCC6'],
  'Xám be': ['#CFC8BC'],
  Nâu: ['#7B4B2C'],
  'Nâu bò': ['#A0582D'],
  'Be nude': ['#E2C3A5'],
  'Hồng phấn': ['#F0BFC0'],
  'Đỏ rượu': ['#6B1F2E'],
  'Hồng pastel': ['#F3CFD2'],
  Be: ['#DCC3A6'],
  'Xanh sage': ['#A9B89E'],
  'Đỏ cherry': ['#7A1F2B'],
  'Vàng bò': ['#C8964F'],
  'Nâu da lộn': ['#9A6A43'],
  'Xanh mint': ['#BFE3D6'],
  'Trắng kem': ['#F3EDE1'],
};

export const PROVINCES = [
  'Hà Nội',
  'TP. Hồ Chí Minh',
  'Hải Phòng',
  'Đà Nẵng',
  'Cần Thơ',
  'Huế',
  'An Giang',
  'Bắc Ninh',
  'Cà Mau',
  'Cao Bằng',
  'Đắk Lắk',
  'Điện Biên',
  'Đồng Nai',
  'Đồng Tháp',
  'Gia Lai',
  'Hà Tĩnh',
  'Hưng Yên',
  'Khánh Hòa',
  'Lai Châu',
  'Lâm Đồng',
  'Lạng Sơn',
  'Lào Cai',
  'Nghệ An',
  'Ninh Bình',
  'Phú Thọ',
  'Quảng Ngãi',
  'Quảng Ninh',
  'Quảng Trị',
  'Sơn La',
  'Tây Ninh',
  'Thái Nguyên',
  'Thanh Hóa',
  'Tuyên Quang',
  'Vĩnh Long',
];

export const CUSTOMER_CANCEL_REASONS = [
  'Tôi muốn thay đổi size hoặc màu sắc',
  'Tôi muốn thay đổi địa chỉ giao hàng',
  'Tôi đặt nhầm sản phẩm',
  'Tôi không còn nhu cầu mua nữa',
];

export const PRICE_RANGES = [
  { id: 'u1', label: 'Dưới 1 triệu', min: 0, max: 999999 },
  { id: '1-3', label: '1 – 3 triệu', min: 1000000, max: 3000000 },
  { id: '3-5', label: '3 – 5 triệu', min: 3000000, max: 5000000 },
  { id: 'o5', label: 'Trên 5 triệu', min: 5000000, max: undefined },
];
