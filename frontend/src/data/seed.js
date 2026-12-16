import { mulberry32, objectId } from '@/services/ids';
import { mockHash } from '@/services/security';
import { SHIPPING_FEE } from '@/constants';

export const DEMO_ACCOUNTS = [
  { label: 'Khách hàng', email: 'lan.nguyen@gmail.com', password: '123456' },
  { label: 'Quản trị viên', email: 'admin@shoestore.vn', password: 'admin123' },
  { label: 'Tài khoản bị khóa', email: 'thinh.do@gmail.com', password: '123456' },
];
const CATEGORY_DEFS = [
  { key: 'sneaker', name: 'Sneaker', description: 'Những đôi sneaker tối giản, dễ phối đồ cho nhịp sống thường ngày — từ cổ thấp kinh điển đến phong cách retro.' },
  { key: 'sport', name: 'Giày thể thao', description: 'Giày chạy bộ và tập luyện với công nghệ đệm hiện đại, nâng đỡ tối ưu cho từng sải bước.' },
  { key: 'leather', name: 'Giày da', description: 'Giày da thủ công thanh lịch cho công sở và những dịp trang trọng, bền đẹp theo thời gian.' },
  { key: 'heels', name: 'Giày cao gót', description: 'Giày cao gót nữ tính với nhiều độ cao và kiểu gót, tôn dáng mà vẫn êm ái.' },
  { key: 'flats', name: 'Giày búp bê', description: 'Giày búp bê mềm mại, nhẹ nhàng — người bạn đồng hành cho những ngày dài năng động.' },
  { key: 'boots', name: 'Boots', description: 'Boots cá tính từ Chelsea, combat đến cổ lửng, chắc chắn và ấm áp trong mọi hành trình.' },
];

const CARE = {
  sneaker: 'Lau bằng khăn ẩm và dung dịch vệ sinh giày chuyên dụng. Tránh giặt máy và phơi trực tiếp dưới nắng gắt.',
  sport: 'Giặt tay bằng nước mát và bàn chải mềm, tháo lót giày phơi riêng nơi thoáng gió. Không sấy nóng.',
  leather: 'Đánh xi cùng màu định kỳ, đặt cây giữ phom khi không sử dụng. Tránh để giày tiếp xúc nước mưa lâu.',
  heels: 'Lau nhẹ bằng khăn mềm, cất trong hộp hoặc túi vải để tránh trầy xước. Thay đầu gót khi bị mòn.',
  flats: 'Lau nhẹ bằng khăn khô hoặc hơi ẩm, cất giữ trong túi vải nơi khô thoáng.',
  boots: 'Vệ sinh bùn đất sau khi sử dụng, bảo dưỡng da bằng sáp chuyên dụng và nhồi giấy giữ phom.',
};

const PRODUCT_DEFS = [
  {
    cat: 'sneaker', name: "Nike Air Force 1 '07", brand: 'Nike', gender: 'UNISEX', price: 2929000, oldPrice: 2829000,
    img: 'nike-air-force-1', sku: 'NK-AF1', days: 300, colors: [['Trắng', 'WHT'], ['Đen', 'BLK']], sizes: [38, 39, 40, 41, 42],
    stock: { 'WHT-38': 15, 'WHT-39': 20, 'BLK-38': 0, 'BLK-40': 10 },
    desc: 'Biểu tượng đường phố từ năm 1982 trở lại với phom dáng cổ thấp kinh điển, da trơn cao cấp và đệm Air êm ái. Thiết kế tối giản giúp bạn dễ dàng phối cùng quần jeans, chân váy hay đồ thể thao.',
    attrs: { 'Kiểu cổ giày': 'Cổ thấp', 'Công nghệ đệm': 'Nike Air ở đế giữa', 'Chất liệu đế': 'Cao su đặc chống trượt', 'Phong cách': 'Đường phố, hằng ngày', 'Chất liệu': 'Thân giày da bò trơn, lót vải lưới thoáng khí' },
  },
  {
    cat: 'sneaker', name: 'Adidas Stan Smith', brand: 'Adidas', gender: 'UNISEX', price: 2500000,
    img: 'adidas-stan-smith', sku: 'AD-STS', days: 260, colors: [['Trắng xanh lá', 'WGN'], ['Trắng hồng', 'WPK']], sizes: [37, 38, 39, 40, 41],
    desc: 'Đôi giày tennis huyền thoại với ba hàng lỗ thoáng khí đặc trưng và gót giày nhấn màu. Phom dáng thanh lịch, sạch sẽ phù hợp cho cả đi làm lẫn dạo phố.',
    attrs: { 'Kiểu cổ giày': 'Cổ thấp', 'Chất liệu đế': 'Cao su lưu hóa', 'Phong cách': 'Tennis cổ điển', 'Chất liệu': 'Da tổng hợp cao cấp, chứa tối thiểu 50% vật liệu tái chế' },
  },
  {
    cat: 'sneaker', name: 'Converse Chuck 70 High Top', brand: 'Converse', gender: 'UNISEX', price: 1900000,
    img: 'converse-chuck-70', sku: 'CV-C70', days: 240, colors: [['Kem', 'CRM'], ['Đen', 'BLK']], sizes: [36, 37, 38, 39, 40],
    inactiveVariants: ['BLK-36'],
    desc: 'Phiên bản cao cấp của dòng Chuck Taylor với vải canvas dày hơn, đế bóng màu ngà và lót đệm êm ái hơn. Một thiết kế vượt thời gian cho tủ đồ của mọi phong cách.',
    attrs: { 'Kiểu cổ giày': 'Cổ cao', 'Chất liệu đế': 'Cao su lưu hóa bóng', 'Phong cách': 'Vintage, cổ điển', 'Chất liệu': 'Vải canvas 12 oz dày dặn, lót đệm OrthoLite', 'Bảo quản': 'Chải sạch bụi bằng bàn chải mềm, giặt tay với nước lạnh và xà phòng trung tính. Phơi nơi thoáng mát.' },
  },
  {
    cat: 'sneaker', name: 'New Balance 550', brand: 'New Balance', gender: 'UNISEX', price: 3290000,
    img: 'new-balance-550', sku: 'NB-550', days: 12, colors: [['Trắng xanh lá', 'WGN'], ['Trắng xám', 'WGY']], sizes: [38, 39, 40, 41],
    desc: 'Lấy cảm hứng từ giày bóng rổ năm 1989, New Balance 550 mang phom dáng retro chắc chắn với các mảng da phối màu tinh tế. Lựa chọn hoàn hảo cho phong cách thanh lịch pha chút hoài cổ.',
    attrs: { 'Kiểu cổ giày': 'Cổ thấp, đệm cổ dày', 'Chất liệu đế': 'Cao su', 'Phong cách': 'Retro bóng rổ thập niên 80', 'Chất liệu': 'Da thật kết hợp da lộn, lót vải' },
  },
  {
    cat: 'sport', name: 'Nike Pegasus 41', brand: 'Nike', gender: 'MALE', price: 3829000, oldPrice: 3669000,
    img: 'nike-pegasus-41', sku: 'NK-PG41', days: 150, colors: [['Xanh navy', 'NVY'], ['Xám', 'GRY']], sizes: [40, 41, 42, 43, 44],
    stock: { 'NVY-41': 2 },
    desc: 'Người bạn chạy bộ đáng tin cậy với lớp đệm ReactX nhẹ, đàn hồi và hai bộ Air Zoom ở mũi và gót. Thân giày lưới thoáng khí giữ chân luôn khô thoáng trên mọi cung đường.',
    attrs: { 'Công nghệ đệm': 'ReactX Foam kết hợp Air Zoom', 'Chất liệu đế': 'Cao su waffle bền bỉ', 'Loại hoạt động': 'Chạy bộ đường phố, tập luyện hằng ngày', 'Độ chênh gót – mũi': '10 mm', 'Chất liệu': 'Lưới kỹ thuật engineered mesh thoáng khí' },
  },
  {
    cat: 'sport', name: 'Adidas Ultraboost Light Nữ', brand: 'Adidas', gender: 'FEMALE', price: 4800000,
    img: 'adidas-ultraboost-light', sku: 'AD-UBL', days: 20, colors: [['Hồng nhạt', 'LPK'], ['Trắng', 'WHT']], sizes: [36, 37, 38, 39],
    desc: 'Phiên bản Ultraboost nhẹ nhất từ trước đến nay với đệm Light BOOST êm ái, hoàn trả năng lượng cho mỗi bước chạy. Thân dệt Primeknit ôm sát như một đôi tất, tông hồng nhạt nữ tính.',
    attrs: { 'Công nghệ đệm': 'Light BOOST hoàn trả năng lượng', 'Chất liệu đế': 'Cao su Continental™', 'Loại hoạt động': 'Chạy bộ, đi bộ, tập gym', 'Độ chênh gót – mũi': '10 mm', 'Chất liệu': 'Vải dệt Primeknit+ ôm chân' },
  },
  {
    cat: 'sport', name: 'ASICS Gel-Kayano 31', brand: 'ASICS', gender: 'MALE', price: 4290000,
    img: 'asics-gel-kayano-31', sku: 'AS-GK31', days: 180, colors: [['Đen mint', 'BMT'], ['Xám', 'GRY']], sizes: [40, 41, 42, 43],
    desc: 'Dòng giày ổn định hàng đầu của ASICS với hệ thống 4D Guidance System giúp kiểm soát lật cổ chân tự nhiên. Đệm PureGEL ở gót hấp thụ chấn động hiệu quả cho những buổi chạy dài.',
    attrs: { 'Công nghệ đệm': 'FF BLAST™ PLUS ECO & PureGEL™', 'Chất liệu đế': 'Cao su AHAR™ chống mài mòn', 'Loại hoạt động': 'Chạy bộ đường dài, hỗ trợ ổn định', 'Độ chênh gót – mũi': '10 mm', 'Chất liệu': 'Lưới kỹ thuật hai lớp, lót đệm OrthoLite' },
  },
  {
    cat: 'sport', name: "Biti's Hunter X Lite", brand: "Biti's", gender: 'UNISEX', price: 1099000,
    img: 'bitis-hunter-x', sku: 'BT-HXL', days: 90, colors: [['Xám be', 'GBE'], ['Đen', 'BLK']], sizes: [38, 39, 40, 41, 42],
    desc: 'Thương hiệu Việt với đôi giày thể thao siêu nhẹ, đế LiteFlex êm ái cùng thân dệt thoáng khí phù hợp khí hậu nhiệt đới. Kiểu dáng năng động cho cả tập luyện lẫn đi chơi.',
    attrs: { 'Công nghệ đệm': 'LiteFlex 2.0 siêu nhẹ', 'Chất liệu đế': 'Phylon kết hợp cao su', 'Loại hoạt động': 'Đi bộ, chạy nhẹ, dạo phố', 'Độ chênh gót – mũi': '8 mm', 'Chất liệu': 'Vải dệt Liteknit thoáng khí' },
  },
  {
    cat: 'leather', name: 'Clarks Craftmaster Oxford', brand: 'Clarks', gender: 'MALE', price: 3450000,
    img: 'clarks-oxford', sku: 'CL-OXF', days: 220, colors: [['Nâu', 'BRN'], ['Đen', 'BLK']], sizes: [40, 41, 42, 43],
    desc: 'Đôi Oxford mũi cap-toe kinh điển được hoàn thiện thủ công từ da bò nguyên tấm, mang lại vẻ lịch lãm chuẩn mực cho quý ông công sở. Đế khâu Goodyear bền bỉ, có thể thay đế.',
    attrs: { 'Loại da': 'Da bò nguyên tấm (full-grain)', 'Dáng mũi giày': 'Mũi tròn, cap-toe', 'Kiểu buộc': 'Dây buộc kín (Oxford)', 'Đế giày': 'Đế da khâu Goodyear', 'Chất liệu': 'Thân da bò, lót da cừu mềm' },
  },
  {
    cat: 'leather', name: 'Ecco Penny Loafer Classic', brand: 'Ecco', gender: 'MALE', price: 3990000,
    img: 'ecco-penny-loafer', sku: 'EC-PLF', days: 200, colors: [['Nâu bò', 'CGN'], ['Đen', 'BLK']], sizes: [40, 41, 42, 43],
    inactiveVariants: ['BLK-43'],
    desc: 'Mẫu loafer xỏ chân với đường chỉ moc-toe tinh tế và quai penny cổ điển. Công nghệ đế FLUIDFORM độc quyền của Ecco giúp bạn thoải mái suốt ngày dài làm việc.',
    attrs: { 'Loại da': 'Da bò thuộc mềm', 'Dáng mũi giày': 'Mũi tròn moc-toe', 'Kiểu buộc': 'Xỏ chân (slip-on)', 'Đế giày': 'Cao su FLUIDFORM™ êm nhẹ', 'Chất liệu': 'Thân da bò, lót da thoáng khí' },
  },
  {
    cat: 'leather', name: 'Pedro Derby Da Trơn', brand: 'Pedro', gender: 'MALE', price: 2190000,
    img: 'pedro-derby', sku: 'PD-DBY', days: 160, colors: [['Đen', 'BLK']], sizes: [39, 40, 41, 42, 43],
    stock: { 'BLK-39': 0, 'BLK-40': 0, 'BLK-41': 0, 'BLK-42': 0, 'BLK-43': 0 },
    desc: 'Thiết kế Derby tối giản với phom dáng hiện đại, phù hợp từ văn phòng đến những buổi tiệc tối. Kiểu buộc dây hở giúp dễ điều chỉnh độ ôm cho bàn chân bè.',
    attrs: { 'Loại da': 'Da bò trơn mờ', 'Dáng mũi giày': 'Mũi tròn thon', 'Kiểu buộc': 'Dây buộc hở (Derby)', 'Đế giày': 'Cao su mỏng chống trượt', 'Chất liệu': 'Thân da bò, lót da tổng hợp' },
  },
  {
    cat: 'leather', name: 'Vascara Loafer Khóa Horsebit', brand: 'Vascara', gender: 'FEMALE', price: 1250000,
    img: 'vascara-horsebit-loafer', sku: 'VS-LHB', days: 70, colors: [['Kem', 'CRM'], ['Đen', 'BLK']], sizes: [35, 36, 37, 38],
    desc: 'Đôi loafer nữ thanh lịch với chi tiết khóa horsebit ánh vàng, tông kem nhẹ nhàng dễ phối cùng quần tây hay chân váy midi. Lót êm giúp bạn tự tin di chuyển cả ngày.',
    attrs: { 'Loại da': 'Da tổng hợp cao cấp', 'Dáng mũi giày': 'Mũi tròn', 'Kiểu buộc': 'Xỏ chân, khóa horsebit kim loại', 'Chiều cao đế': '1,5 cm', 'Chất liệu': 'Da tổng hợp mềm, lót da' },
  },
  {
    cat: 'heels', name: 'Juno Pump Mũi Nhọn 7cm', brand: 'Juno', gender: 'FEMALE', price: 690000, oldPrice: 650000,
    img: 'juno-pointed-pump', sku: 'JN-PMP', days: 130, colors: [['Be nude', 'NUD'], ['Đen', 'BLK'], ['Hồng phấn', 'PPK']], sizes: [35, 36, 37, 38],
    inactiveVariants: ['PPK-38'],
    desc: 'Mẫu pump mũi nhọn kinh điển với gót 7cm vừa phải — đủ tôn dáng mà vẫn dễ đi cho nàng công sở. Bề mặt da bóng sang trọng, màu be nude giúp đôi chân trông thon dài hơn.',
    attrs: { 'Chiều cao gót': '7 cm', 'Kiểu gót': 'Gót nhọn (stiletto)', 'Kiểu quai': 'Không quai', 'Dáng mũi giày': 'Mũi nhọn', 'Chất liệu': 'Da bóng (patent) tổng hợp, lót da mềm' },
  },
  {
    cat: 'heels', name: 'Vascara Sandal Quai Mảnh 9cm', brand: 'Vascara', gender: 'FEMALE', price: 850000,
    img: 'vascara-strappy-sandal', sku: 'VS-SQM', days: 45, colors: [['Trắng kem', 'TKM'], ['Đen', 'BLK']], sizes: [35, 36, 37, 38],
    desc: 'Thiết kế quai mảnh đan chéo tinh tế cùng gót cao 9cm, lựa chọn lý tưởng cho những buổi tiệc và sự kiện. Quai cổ chân có khóa cài giúp cố định chắc chắn.',
    attrs: { 'Chiều cao gót': '9 cm', 'Kiểu gót': 'Gót nhọn thanh mảnh', 'Kiểu quai': 'Quai mảnh đan chéo, quai cổ chân có khóa', 'Dáng mũi giày': 'Mũi hở', 'Chất liệu': 'Da tổng hợp mềm, đế lót đệm êm' },
  },
  {
    cat: 'heels', name: 'Charles & Keith Slingback Gót Vuông', brand: 'Charles & Keith', gender: 'FEMALE', price: 1390000,
    img: 'ck-slingback', sku: 'CK-SLB', days: 25, colors: [['Hồng phấn', 'PPK'], ['Kem', 'CRM']], sizes: [35, 36, 37, 38],
    desc: 'Đôi slingback gót vuông 5cm vững chãi, tông hồng phấn ngọt ngào mang lại vẻ nữ tính hiện đại. Quai sau có khóa điều chỉnh, phù hợp cả khi đi làm lẫn hẹn hò.',
    attrs: { 'Chiều cao gót': '5 cm', 'Kiểu gót': 'Gót vuông', 'Kiểu quai': 'Quai sau (slingback) có khóa điều chỉnh', 'Dáng mũi giày': 'Mũi nhọn', 'Chất liệu': 'Da tổng hợp mịn, lót da' },
  },
  {
    cat: 'heels', name: 'Sam Edelman Mary Jane Gót Thô', brand: 'Sam Edelman', gender: 'FEMALE', price: 2650000, status: 'INACTIVE',
    img: 'sam-edelman-mary-jane', sku: 'SE-MJH', days: 230, colors: [['Đỏ rượu', 'BUR'], ['Đen', 'BLK']], sizes: [35, 36, 37, 38],
    desc: 'Mary Jane phiên bản gót thô 6cm với bề mặt da bóng đỏ rượu đầy cuốn hút. Quai ngang có khóa cài mang tinh thần cổ điển pha chút hiện đại.',
    attrs: { 'Chiều cao gót': '6 cm', 'Kiểu gót': 'Gót thô (block heel)', 'Kiểu quai': 'Quai ngang Mary Jane có khóa', 'Dáng mũi giày': 'Mũi tròn', 'Chất liệu': 'Da bóng patent, lót da' },
  },
  {
    cat: 'flats', name: 'Juno Búp Bê Nơ Satin', brand: 'Juno', gender: 'FEMALE', price: 450000,
    img: 'juno-satin-ballet', sku: 'JN-BNS', days: 55, colors: [['Hồng pastel', 'PPS'], ['Kem', 'CRM']], sizes: [35, 36, 37, 38],
    desc: 'Giày búp bê vải satin bóng nhẹ với chiếc nơ nhỏ xinh ở mũi — điểm nhấn ngọt ngào cho set đồ dạo phố. Lót đệm êm, siêu nhẹ, đi cả ngày không mỏi.',
    attrs: { 'Dáng mũi giày': 'Mũi tròn', 'Chi tiết trang trí': 'Nơ satin nhỏ ở mũi', 'Độ êm lót': 'Lót đệm mút 5 mm', 'Chiều cao đế': '1 cm', 'Chất liệu': 'Vải satin mềm, lót da tổng hợp', 'Bảo quản': 'Lau nhẹ bằng khăn khô, tránh để nước thấm vào vải satin. Cất giữ trong túi vải.' },
  },
  {
    cat: 'flats', name: 'Repetto Cendrillon Ballerina', brand: 'Repetto', gender: 'FEMALE', price: 5900000,
    img: 'repetto-cendrillon', sku: 'RP-CDL', days: 260, colors: [['Be', 'BEE'], ['Đen', 'BLK']], sizes: [35, 36, 37, 38],
    stock: { 'BLK-35': 0, 'BLK-36': 0, 'BLK-37': 0, 'BLK-38': 0, 'BEE-37': 4 },
    desc: 'Đôi ballerina huyền thoại ra đời năm 1956, được may thủ công tại Pháp theo kỹ thuật "stitch and return" giúp giày mềm mại như giày múa. Da cừu non mịn màng, ôm chân tuyệt đối.',
    attrs: { 'Dáng mũi giày': 'Mũi tròn mềm', 'Chi tiết trang trí': 'Viền dây rút thắt nơ', 'Độ êm lót': 'Kỹ thuật may lộn "stitch and return"', 'Chiều cao đế': '0,5 cm', 'Chất liệu': 'Da cừu non nguyên tấm, lót da' },
  },
  {
    cat: 'flats', name: 'Vascara Búp Bê Mũi Vuông', brand: 'Vascara', gender: 'FEMALE', price: 590000,
    img: 'vascara-square-flat', sku: 'VS-BMV', days: 35, colors: [['Xanh sage', 'SGE'], ['Trắng', 'WHT']], sizes: [35, 36, 37, 38],
    desc: 'Mũi vuông thời thượng kết hợp gam xanh sage dịu mắt tạo nên đôi búp bê thanh lịch, hiện đại. Lót memory foam ôm theo dáng chân, mang lại cảm giác êm ái.',
    attrs: { 'Dáng mũi giày': 'Mũi vuông', 'Chi tiết trang trí': 'Tối giản, viền thun mảnh', 'Độ êm lót': 'Lót đệm memory foam', 'Chiều cao đế': '1 cm', 'Chất liệu': 'Da tổng hợp mềm, lót vải' },
  },
  {
    cat: 'flats', name: 'Charles & Keith Mary Jane Đế Bệt', brand: 'Charles & Keith', gender: 'FEMALE', price: 1190000,
    img: 'ck-mary-jane-flat', sku: 'CK-MJF', days: 110, colors: [['Đen', 'BLK'], ['Nâu', 'BRN']], sizes: [35, 36, 37, 38],
    desc: 'Mary Jane đế bệt mang hơi thở cổ điển với quai ngang khóa kim loại tinh xảo. Phối cùng tất cao cổ và chân váy xếp ly cho phong cách thanh lịch kiểu Pháp.',
    attrs: { 'Dáng mũi giày': 'Mũi tròn', 'Chi tiết trang trí': 'Quai ngang có khóa kim loại', 'Độ êm lót': 'Lót đệm êm', 'Chiều cao đế': '1,5 cm', 'Chất liệu': 'Da mềm tổng hợp' },
  },
  {
    cat: 'boots', name: 'Dr. Martens 1460 Smooth', brand: 'Dr. Martens', gender: 'UNISEX', price: 4990000,
    img: 'dr-martens-1460', sku: 'DM-1460', days: 280, colors: [['Đen', 'BLK'], ['Đỏ cherry', 'CHR']], sizes: [38, 39, 40, 41, 42],
    inactiveVariants: ['CHR-42'],
    desc: 'Đôi boot 8 lỗ biểu tượng từ năm 1960 với đường chỉ vàng đặc trưng và đế AirWair đệm khí. Da Smooth bền bỉ, càng đi càng ôm chân và mang đậm dấu ấn cá nhân.',
    attrs: { 'Chiều cao cổ': '8 lỗ xỏ dây (~20 cm)', 'Kiểu đóng': 'Dây buộc', 'Chống nước': 'Kháng nước nhẹ', 'Chất liệu đế': 'Đế AirWair™ đệm khí, chống dầu và mài mòn', 'Chất liệu': 'Da Smooth bóng mờ, may viền Goodyear chỉ vàng', 'Bảo quản': 'Đánh xi Wonder Balsam định kỳ để giữ da mềm và bóng. Lau sạch bùn đất sau khi sử dụng.' },
  },
  {
    cat: 'boots', name: 'Timberland 6-Inch Premium', brand: 'Timberland', gender: 'MALE', price: 5500000, status: 'INACTIVE',
    img: 'timberland-6inch', sku: 'TB-6IN', days: 340, colors: [['Vàng bò', 'WHE']], sizes: [40, 41, 42, 43],
    desc: 'Đôi boot vàng bò kinh điển với khả năng chống nước hoàn toàn, cổ đệm êm và đế gai bám đường. Phù hợp cho những chuyến dã ngoại cũng như phong cách đường phố mạnh mẽ.',
    attrs: { 'Chiều cao cổ': '6 inch (~15 cm)', 'Kiểu đóng': 'Dây buộc, khoen kim loại chống gỉ', 'Chống nước': 'Chống nước hoàn toàn (đường may kín)', 'Chất liệu đế': 'Cao su gai lug chống trượt', 'Chất liệu': 'Da nubuck cao cấp, cổ đệm da' },
  },
  {
    cat: 'boots', name: 'Clarks Chelsea Da Lộn', brand: 'Clarks', gender: 'MALE', price: 3690000, oldPrice: 3490000,
    img: 'clarks-chelsea', sku: 'CL-CHS', days: 85, colors: [['Nâu da lộn', 'SUE'], ['Xám', 'GRY']], sizes: [40, 41, 42, 43],
    desc: 'Chelsea boot da lộn ấm áp với thun co giãn hai bên giúp xỏ chân dễ dàng và đế crepe êm nhẹ. Một món đồ không thể thiếu cho phong cách smart-casual.',
    attrs: { 'Chiều cao cổ': 'Cổ lửng (~14 cm)', 'Kiểu đóng': 'Xỏ chân, thun co giãn hai bên', 'Chống nước': 'Xử lý chống thấm bề mặt', 'Chất liệu đế': 'Cao su crepe tự nhiên', 'Chất liệu': 'Da lộn (suede) cao cấp, lót da', 'Bảo quản': 'Dùng bàn chải chuyên dụng cho da lộn, xịt chống thấm trước khi sử dụng. Tránh lau bằng khăn ướt.' },
  },
  {
    cat: 'boots', name: 'Juno Boot Cổ Lửng Gót Vuông', brand: 'Juno', gender: 'FEMALE', price: 1290000,
    img: 'juno-ankle-boot', sku: 'JN-BCL', days: 30, colors: [['Kem', 'CRM'], ['Đen', 'BLK']], sizes: [35, 36, 37, 38],
    desc: 'Boot cổ lửng tông kem thanh lịch với gót vuông 5cm vững chãi. Khóa kéo bên trong tiện lợi, dễ phối cùng váy liền hoặc quần ống suông.',
    attrs: { 'Chiều cao cổ': 'Cổ lửng (~16 cm)', 'Kiểu đóng': 'Khóa kéo bên trong', 'Chống nước': 'Không', 'Chất liệu đế': 'Gót vuông 5 cm, đế cao su', 'Chất liệu': 'Da tổng hợp mềm, lót vải' },
  },
];

const CUSTOMER_DEFS = [
  { name: 'Nguyễn Thị Lan', email: 'lan.nguyen@gmail.com', phone: '0912345678', address: 'Số 25 ngõ 102 Trường Chinh, Phường Kim Liên', province: 'Hà Nội', days: 380 },
  { name: 'Trần Minh Khoa', email: 'khoa.tran@gmail.com', phone: '0903456789', address: '128/6 Lê Văn Sỹ, Phường Nhiêu Lộc', province: 'TP. Hồ Chí Minh', days: 360 },
  { name: 'Lê Hoàng Anh', email: 'hoanganh.le@gmail.com', phone: '0938112233', address: '45 Bạch Đằng, Phường Hải Châu', province: 'Đà Nẵng', days: 340 },
  { name: 'Phạm Thu Trang', email: 'trang.pham@gmail.com', phone: '0977889900', address: 'Số 8 Lạch Tray, Phường Gia Viên', province: 'Hải Phòng', days: 320 },
  { name: 'Võ Quốc Bảo', email: 'bao.vo@gmail.com', phone: '0868234567', address: '72 Trần Hưng Đạo, Phường Ninh Kiều', province: 'Cần Thơ', days: 300 },
  { name: 'Đặng Ngọc Mai', email: 'mai.dang@gmail.com', phone: '0945667788', address: '19 Lê Lợi, Phường Thuận Hóa', province: 'Huế', days: 280 },
  { name: 'Bùi Gia Huy', email: 'huy.bui@gmail.com', phone: '0356789123', address: '230 Võ Văn Ngân, Phường Thủ Đức', province: 'TP. Hồ Chí Minh', days: 250 },
  { name: 'Hoàng Thanh Thảo', email: 'thao.hoang@gmail.com', phone: '0789456123', address: 'Số 3 ngõ 15 Xuân Thủy, Phường Cầu Giấy', province: 'Hà Nội', days: 230 },
  { name: 'Đỗ Đức Thịnh', email: 'thinh.do@gmail.com', phone: '0333222111', address: '56 Hùng Vương, Phường Nha Trang', province: 'Khánh Hòa', days: 220, locked: true },
  { name: 'Ngô Phương Linh', email: 'linh.ngo@gmail.com', phone: '0399887766', address: '14 Phan Đình Phùng, Phường Xuân Hương – Đà Lạt', province: 'Lâm Đồng', days: 200 },
  { name: 'Huỳnh Tấn Phát', email: 'phat.huynh@gmail.com', phone: '0918765432', address: '88 Nguyễn Văn Cừ, Phường Long Xuyên', province: 'An Giang', days: 190 },
  { name: 'Lý Bảo Ngọc', email: 'ngoc.ly@gmail.com', phone: '0901112223', address: '27 Đồng Khởi, Phường Trấn Biên', province: 'Đồng Nai', days: 210, locked: true },
];

const ADMIN_DEFS = [
  { name: 'Nguyễn Minh Quân', email: 'admin@shoestore.vn', phone: '0909686868', days: 420 },
  { name: 'Lê Thu Hà', email: 'ha.le@shoestore.vn', phone: '0909121314', days: 410 },
];

// [customerIndex, status, daysAgo]
const ORDER_PLAN = [
  [0, 'COMPLETED', 150], [0, 'COMPLETED', 75], [0, 'COMPLETED', 20], [0, 'SHIPPING', 3], [0, 'PENDING', 1], [0, 'CANCELLED', 40],
  [1, 'COMPLETED', 190], [1, 'COMPLETED', 95], [1, 'CONFIRMED', 2],
  [2, 'COMPLETED', 170], [2, 'COMPLETED', 60], [2, 'PENDING', 0],
  [3, 'COMPLETED', 130], [3, 'CANCELLED', 85], [3, 'SHIPPING', 4],
  [4, 'COMPLETED', 110], [4, 'COMPLETED', 35],
  [5, 'COMPLETED', 160], [5, 'PENDING', 1], [5, 'CONFIRMED', 2],
  [6, 'COMPLETED', 100], [6, 'CANCELLED', 50],
  [7, 'COMPLETED', 140], [7, 'COMPLETED', 28], [7, 'SHIPPING', 5],
  [8, 'COMPLETED', 180],
  [9, 'COMPLETED', 70], [9, 'PENDING', 0],
  [10, 'COMPLETED', 45], [10, 'CONFIRMED', 3], [10, 'CANCELLED', 12],
  [11, 'COMPLETED', 120],
];

const CANCEL_REASONS = [
  'Tôi muốn thay đổi size hoặc màu sắc',
  'Không liên hệ được với khách hàng để xác nhận đơn hàng',
  'Tôi đặt nhầm sản phẩm',
  'Khách hàng yêu cầu hủy qua hotline do thay đổi kế hoạch',
];

const REVIEW_COMMENTS = {
  5: [
    'Giày rất đẹp, form chuẩn, đi êm chân cả ngày không bị đau. Rất đáng tiền!',
    'Chất liệu xịn, đường may tỉ mỉ. Giao hàng nhanh, đóng gói cẩn thận.',
    'Mua lần thứ hai rồi, vẫn rất hài lòng. Size chuẩn như bảng hướng dẫn.',
    'Màu ngoài đời còn đẹp hơn trong ảnh, phối đồ rất dễ. Sẽ ủng hộ shop dài dài.',
    'Đi làm hay đi chơi đều hợp. Shop tư vấn size rất nhiệt tình.',
    'Êm, nhẹ và thoáng chân. Mình đi bộ cả buổi ở phố cổ mà không thấy mỏi.',
  ],
  4: [
    'Giày đẹp, đi êm nhưng hơi chật ở phần mũi, bạn nào chân bè nên tăng nửa size.',
    'Chất lượng tốt so với giá, giao hàng hơi chậm một chút so với dự kiến.',
    'Form đẹp, đế bám tốt. Mong shop có thêm nhiều màu hơn.',
    'Mấy ngày đầu hơi cứng, đi quen rồi thì rất thoải mái.',
  ],
  3: [
    'Giày ổn, nhưng màu thực tế hơi đậm hơn so với ảnh.',
    'Chất lượng tạm được, lót trong hơi mỏng so với kỳ vọng.',
    'Đi được nhưng hơi nóng chân khi đi lâu ngoài trời.',
  ],
  2: [
    'Đường keo ở mũi giày chưa được chắc chắn, hơi thất vọng.',
    'Size bị lệch so với bảng size, mình phải lót thêm đế mới đi được.',
  ],
  1: ['Đi một ngày là đau gót, đế quá cứng. Không phù hợp với mình.', 'Giày bị lỗi đường may ở gót, không như mong đợi.'],
};

const HIDDEN_COMMENTS = [
  'Inbox mình để mua mẫu y hệt giá chỉ bằng một nửa nhé, ship toàn quốc!!!',
  'Giày như *** vậy mà cũng bán, ai mua là *** !!!',
  'Tìm shop XYZ trên Facebook mua rẻ hơn nhiều, đừng mua ở đây.',
];

export function buildSeed(now = Date.now()) {
  const rand = mulberry32(20261215);
  const DAY = 86_400_000;
  const at = (daysAgo, hour = 10, minute = 0) => {
    const d = new Date(now - daysAgo * DAY);
    d.setHours(hour, minute, 0, 0);
    if (d.getTime() > now) return new Date(now - 45 * 60_000);
    return d;
  };
  const clamp = (d) => (d.getTime() > now ? new Date(now - 30 * 60_000) : d);
  const iso = (d) => d.toISOString();
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];

  const admins = ADMIN_DEFS.map((a) => {
    const created = at(a.days, 9);
    return {
      _id: objectId(created, rand), fullName: a.name, email: a.email, passwordHash: mockHash('admin123'), phone: a.phone,
      role: 'ADMIN', status: 'ACTIVE', createdAt: iso(created), updatedAt: iso(created),
    };
  });
  const customers = CUSTOMER_DEFS.map((c, i) => {
    const created = at(c.days, 8 + (i % 10), (i * 7) % 60);
    const updated = c.locked ? at(14 + i, 15) : created;
    return {
      _id: objectId(created, rand), fullName: c.name, email: c.email, passwordHash: mockHash('123456'), phone: c.phone,
      role: 'CUSTOMER', status: c.locked ? 'LOCKED' : 'ACTIVE', createdAt: iso(created), updatedAt: iso(updated),
    };
  });

  const catCreated = at(430, 9);
  const categories = CATEGORY_DEFS.map((c, i) => {
    const created = new Date(catCreated.getTime() + i * 60_000);
    return { _id: objectId(created, rand), name: c.name, description: c.description, status: 'ACTIVE', createdAt: iso(created) };
  });
  const catId = (k) => categories[CATEGORY_DEFS.findIndex((c) => c.key === k)]._id;

  const stockPool = [0, 3, 4, 6, 8, 9, 11, 12, 14, 16, 18, 20, 22, 25];
  const products = PRODUCT_DEFS.map((p, i) => {
    const created = at(p.days, 9 + (i % 8), (i * 11) % 60);
    const variants = p.colors.flatMap(([color, code]) =>
      p.sizes.map((size) => {
        const key = `${code}-${size}`;
        return {
          sku: `${p.sku}-${key}`,
          size,
          color,
          stock: p.stock?.[key] ?? pick(stockPool),
          status: (p.inactiveVariants?.includes(key) ? 'INACTIVE' : 'ACTIVE'),
        };
      }),
    );
    const updated = p.oldPrice ? at(Math.min(p.days - 1, 30), 14) : created;
    return {
      _id: objectId(created, rand), categoryId: catId(p.cat), name: p.name, brand: p.brand, description: p.desc,
      gender: p.gender, price: p.price,
      attributes: { ...p.attrs, 'Bảo quản': p.attrs['Bảo quản'] ?? CARE[p.cat] },
      images: [`/images/products/${p.img}.jpg`], variants, status: p.status ?? 'ACTIVE',
      createdAt: iso(created), updatedAt: iso(updated),
    };
  });

  const orders = ORDER_PLAN.map(([cIdx, status, daysAgo], idx) => {
    const user = customers[cIdx];
    const def = CUSTOMER_DEFS[cIdx];
    const created = at(daysAgo, 9 + ((idx * 5) % 12), (idx * 13) % 60);
    const itemCount = status === 'COMPLETED' ? (idx % 2 === 0 ? 3 : 2) : 1 + (idx % 2);
    const pool = products
      .map((p, i) => ({ p, i }))
      .filter(({ p }) => p.variants.length > 0 && (status === 'COMPLETED' || status === 'CANCELLED' || p.status === 'ACTIVE'));
    const chosen = new Set();
    while (chosen.size < itemCount) chosen.add(pick(pool).i);
    const items = [...chosen].map((pi) => {
      const p = products[pi];
      const def2 = PRODUCT_DEFS[pi];
      const v = pick(p.variants.filter((x) => x.status === 'ACTIVE'));
      const unitPrice = def2.oldPrice && daysAgo > 30 ? def2.oldPrice : p.price;
      const quantity = rand() < 0.2 ? 2 : 1;
      return {
        productId: p._id, sku: v.sku, productName: p.name, image: p.images[0], size: v.size, color: v.color,
        unitPrice, quantity, totalPrice: unitPrice * quantity,
      };
    });
    const subtotal = items.reduce((s, it) => s + it.totalPrice, 0);
    const completedAt = status === 'COMPLETED' ? clamp(new Date(created.getTime() + (3 + (idx % 3)) * DAY + 5 * 3_600_000)) : null;
    const cancelledAt = status === 'CANCELLED' ? clamp(new Date(created.getTime() + 6 * 3_600_000)) : null;
    const progressed = status === 'CONFIRMED' || status === 'SHIPPING' ? clamp(new Date(created.getTime() + 20 * 3_600_000)) : created;
    const updated = completedAt ?? cancelledAt ?? progressed;
    const yy = String(created.getFullYear()).slice(2);
    const mm = String(created.getMonth() + 1).padStart(2, '0');
    const dd = String(created.getDate()).padStart(2, '0');
    const gift = idx === 7 ? { recipientName: 'Trần Minh Thư', phone: '0987123456' } : null;
    return {
      _id: objectId(created, rand),
      orderCode: `SS${yy}${mm}${dd}${String(idx + 1).padStart(3, '0')}`,
      userId: user._id,
      items,
      shippingAddress: {
        recipientName: gift?.recipientName ?? user.fullName,
        phone: gift?.phone ?? user.phone,
        address: def.address,
        province: def.province,
        note: idx % 4 === 0 ? 'Gọi trước khi giao, giao giờ hành chính giúp mình.' : idx % 5 === 0 ? 'Để hàng ở quầy lễ tân nếu không có người nhận.' : '',
      },
      subtotal, shippingFee: SHIPPING_FEE, totalAmount: subtotal + SHIPPING_FEE, paymentMethod: 'COD', status,
      cancelReason: status === 'CANCELLED' ? CANCEL_REASONS[idx % CANCEL_REASONS.length] : null,
      createdAt: iso(created), updatedAt: iso(updated),
      completedAt: completedAt ? iso(completedAt) : null,
      cancelledAt: cancelledAt ? iso(cancelledAt) : null,
    };
  });

  // Reviews only exist for products bought by the reviewer in a COMPLETED order.
  const combos = orders
    .filter((o) => o.status === 'COMPLETED')
    .flatMap((o) => o.items.map((it) => ({ userId: o.userId, productId: it.productId, orderId: o._id, completedAt: o.completedAt })));
  const demoId = customers[0]._id;
  const demoCombos = combos.filter((c) => c.userId === demoId).slice(0, 2);
  const otherCombos = combos.filter((c) => c.userId !== demoId).slice(0, 34);
  const ratings = [5, 5, 4, 5, 4, 3, 1, 5, 4, 2, 5, 4, 5, 1, 5, 4, 3, 2, 5, 4, 5, 5, 2, 4, 5, 3, 5, 4, 5, 5, 1, 4, 4, 5];
  const hiddenAt = [6, 17, 28];
  const deletedAt = [12, 23];
  const counters = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const makeReview = (c, rating, status, comment) => {
    const created = clamp(new Date(new Date(c.completedAt).getTime() + (1 + Math.floor(rand() * 5)) * DAY + 2 * 3_600_000));
    const text = comment ?? REVIEW_COMMENTS[rating][counters[rating]++ % REVIEW_COMMENTS[rating].length];
    return {
      _id: objectId(created, rand), userId: c.userId, productId: c.productId, orderId: c.orderId, rating, comment: text, status,
      createdAt: iso(created), updatedAt: iso(created),
    };
  };
  const reviews = [
    ...demoCombos.map((c, i) => makeReview(c, i === 0 ? 5 : 4, 'VISIBLE')),
    ...otherCombos.map((c, i) => {
      const h = hiddenAt.indexOf(i);
      if (h >= 0) return makeReview(c, h === 1 ? 1 : ratings[i], 'HIDDEN', HIDDEN_COMMENTS[h]);
      return makeReview(c, ratings[i], deletedAt.includes(i) ? 'DELETED' : 'VISIBLE');
    }),
  ];

  // Carts: 11 customers have a cart document (some empty, some holding invalid items for demo states).
  const byName = (name) => products.find((x) => x.name === name);
  const skuOf = (name, suffix) => `${PRODUCT_DEFS.find((d) => d.name === name).sku}-${suffix}`;
  const item = (name, suffix, quantity = 1) => ({ productId: byName(name)._id, sku: skuOf(name, suffix), quantity });
  const cartItems = [
    [item("Nike Air Force 1 '07", 'WHT-39'), item('Juno Búp Bê Nơ Satin', 'PPS-37'), item('Clarks Chelsea Da Lộn', 'SUE-42')],
    [item("Nike Air Force 1 '07", 'BLK-38'), item('Timberland 6-Inch Premium', 'WHE-42')],
    [item('Nike Pegasus 41', 'NVY-41', 4), item("Biti's Hunter X Lite", 'GBE-40')],
    [item('Sam Edelman Mary Jane Gót Thô', 'BUR-37'), item('Adidas Stan Smith', 'WGN-38', 2)],
    [],
    [item('Adidas Ultraboost Light Nữ', 'LPK-37'), item('Repetto Cendrillon Ballerina', 'BEE-36')],
    [],
    [item('Converse Chuck 70 High Top', 'CRM-38', 2)],
    [item('Dr. Martens 1460 Smooth', 'BLK-41')],
    [],
    [item('New Balance 550', 'WGN-40'), item('Converse Chuck 70 High Top', 'BLK-36')],
  ];
  const carts = cartItems.map((items, i) => {
    const updated = at(2 + i, 20, (i * 9) % 60);
    return { _id: objectId(updated, rand), userId: customers[i]._id, items, updatedAt: iso(updated) };
  });

  const cartPrices = {};
  carts.forEach((c) => {
    cartPrices[c.userId] = {};
    c.items.forEach((it) => {
      cartPrices[c.userId][it.sku] = products.find((x) => x._id === it.productId).price;
    });
  });
  // The Chelsea boot price went up after Lan added it to her cart.
  cartPrices[customers[0]._id][skuOf('Clarks Chelsea Da Lộn', 'SUE-42')] = 3490000;

  return {
    db: { users: [...admins, ...customers], categories, products, carts, orders, reviews },
    client: { guestCart: [], cartPrices, checkoutKeys: {} },
  };
}
