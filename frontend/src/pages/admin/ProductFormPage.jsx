import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { AlertCircle, ArrowLeft, ImagePlus, Link2, PackagePlus, Plus, Sparkles, Star, Trash2, Wand2, X } from 'lucide-react';
import { COLOR_SWATCH, EU_SIZES, GENDER_LABEL } from '@/constants';
import { useAsync, useDocumentTitle } from '@/hooks/useAsync';
import { productService, validateProductPayload } from '@/services/productService.mock';
import { categoryService } from '@/services/categoryService.mock';
import { ApiError } from '@/services/http';
import { useToast } from '@/context/ToastContext';
import { cn, normalize, resolveImage } from '@/utils/format';
import { AdminPageHeader } from '@/layouts/AdminLayout';
import Button from '@/components/ui/Button';
import { FormField, SelectField, Switch, TextareaField, TextField } from '@/components/ui/Field';
import ColorSwatch from '@/components/ui/ColorSwatch';
import { EmptyState, PageLoader } from '@/components/ui/States';
const ATTR_TEMPLATES = {
  Sneaker: ['Kiểu cổ giày', 'Chất liệu đế', 'Phong cách'],
  'Giày thể thao': ['Công nghệ đệm', 'Chất liệu đế', 'Loại hoạt động', 'Độ chênh gót – mũi'],
  'Giày da': ['Loại da', 'Dáng mũi giày', 'Kiểu buộc', 'Đế giày'],
  'Giày cao gót': ['Chiều cao gót', 'Kiểu gót', 'Kiểu quai', 'Dáng mũi giày'],
  'Giày búp bê': ['Dáng mũi giày', 'Chi tiết trang trí', 'Độ êm lót', 'Chiều cao đế'],
  Boots: ['Chiều cao cổ', 'Kiểu đóng', 'Chống nước', 'Chất liệu đế'],
};

let seq = 0;
const uid = () => `r${++seq}`;
const initialsOf = (s, n) =>
  normalize(s)
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (/^\d+$/.test(w) ? w : w[0]))
    .join('')
    .toUpperCase()
    .slice(0, n);

function suggestSku(brand, name, color, size) {
  const b = normalize(brand).replace(/[^a-z0-9]/g, '').slice(0, 2).toUpperCase() || 'SS';
  const m = initialsOf(name, 4) || 'SP';
  const c = initialsOf(color, 3) || 'XX';
  return `${b}-${m}-${c}-${size || '00'}`;
}

async function fileToDataUrl(file, max = 900) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

const EMPTY = { name: '', categoryId: '', brand: '', gender: '', price: '', description: '', status: 'ACTIVE', images: [], attributes: [], variants: [] };

function Section({ letter, title, description, children, action, id }) {
  return (
    <section id={id} className="card scroll-mt-6 p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-mint text-sm font-bold text-primary">{letter}</span>
          <div>
            <h2 className="font-semibold text-ink">{title}</h2>
            {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
          </div>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export default function ProductFormPage() {
  const { id } = useParams();
  const isEdit = !!id;
  useDocumentTitle(isEdit ? 'Chỉnh sửa sản phẩm' : 'Thêm sản phẩm');
  const navigate = useNavigate();
  const toast = useToast();
  const existing = useAsync(() => (id ? productService.adminGet(id) : Promise.resolve(null)), [id]);
  const categories = useAsync(() => categoryService.adminAll(), []);
  const brands = useAsync(() => productService.brands(), []);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [imageUrl, setImageUrl] = useState('');
  const [imageError, setImageError] = useState('');
  const [gen, setGen] = useState({ open: false, colors: '', from: '36', to: '40', stock: '10' });
  const initialized = useRef(false);
  const fileRef = useRef(null);

  useEffect(() => {
    const p = existing.data?.product;
    if (!p || initialized.current) return;
    initialized.current = true;
    setForm({
      name: p.name,
      categoryId: p.categoryId,
      brand: p.brand,
      gender: p.gender,
      price: String(p.price),
      description: p.description,
      status: p.status === 'ACTIVE' ? 'ACTIVE' : 'INACTIVE',
      images: [...p.images],
      attributes: Object.entries(p.attributes).map(([name, value]) => ({ key: uid(), name, value })),
      variants: p.variants.map((v) => ({ key: uid(), sku: v.sku, size: String(v.size), color: v.color, stock: String(v.stock), status: v.status })),
    });
  }, [existing.data]);

  const patch = (p) => setForm((f) => ({ ...f, ...p }));
  const clearErr = (...keys) => setErrors((e) => {
    const n = { ...e };
    keys.forEach((k) => delete n[k]);
    return n;
  });

  const categoryName = categories.data?.find((c) => c._id === form.categoryId)?.name;
  const template = categoryName ? ATTR_TEMPLATES[categoryName] : undefined;

  const toPayload = () => ({
    name: form.name,
    categoryId: form.categoryId,
    brand: form.brand,
    gender: form.gender,
    price: Number(form.price.replace(/\D/g, '')),
    description: form.description,
    status: form.status,
    images: form.images,
    attributes: Object.fromEntries(form.attributes.filter((a) => a.name.trim()).map((a) => [a.name.trim(), a.value.trim()])),
    variants: form.variants.map((v) => ({ sku: v.sku, size: Number(v.size), color: v.color, stock: v.stock.trim() === '' ? NaN : Number(v.stock), status: v.status })),
  });

  const validateAttributes = () => {
    const names = form.attributes.map((a) => normalize(a.name)).filter(Boolean);
    if (new Set(names).size !== names.length) return 'Tên thuộc tính bị trùng';
    if (form.attributes.some((a) => a.name.trim() && !a.value.trim())) return 'Vui lòng nhập giá trị cho mọi thuộc tính';
    if (form.attributes.some((a) => !a.name.trim() && a.value.trim())) return 'Vui lòng nhập tên cho mọi thuộc tính';
  };

  const save = async () => {
    const payload = toPayload();
    const errs = validateProductPayload(payload, id, false);
    const attrErr = validateAttributes();
    if (attrErr) errs.attributes = attrErr;
    setErrors(errs);
    if (Object.keys(errs).length) {
      toast.error('Vui lòng kiểm tra lại thông tin', `Có ${Object.keys(errs).length} trường chưa hợp lệ.`);
      return;
    }
    setSaving(true);
    try {
      await productService.save(payload, id);
      toast.success(isEdit ? 'Đã cập nhật sản phẩm' : 'Đã thêm sản phẩm mới', payload.name);
      navigate('/admin/products');
    } catch (err) {
      const a = err;
      if (a.fieldErrors) setErrors(a.fieldErrors);
      toast.error('Không thể lưu sản phẩm', a.message);
    } finally {
      setSaving(false);
    }
  };

  const addFiles = async (files) => {
    if (!files?.length) return;
    setImageError('');
    const out = [];
    for (const f of Array.from(files)) {
      if (!f.type.startsWith('image/')) {
        setImageError(`“${f.name}” không phải tệp hình ảnh`);
        continue;
      }
      if (f.size > 5 * 1024 * 1024) {
        setImageError(`“${f.name}” vượt quá 5MB`);
        continue;
      }
      try {
        out.push(await fileToDataUrl(f));
      } catch {
        setImageError(`Không thể đọc tệp “${f.name}”`);
      }
    }
    if (out.length) {
      patch({ images: [...form.images, ...out] });
      clearErr('images');
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  const addUrl = () => {
    const u = imageUrl.trim();
    if (!/^(https?:\/\/|\/)\S+$/i.test(u)) return setImageError('URL hình ảnh không hợp lệ (bắt đầu bằng http(s):// hoặc /)');
    if (form.images.includes(u)) return setImageError('Hình ảnh này đã được thêm');
    patch({ images: [...form.images, u] });
    setImageUrl('');
    setImageError('');
    clearErr('images');
  };

  const updateVariant = (key, p, i) => {
    setForm((f) => ({ ...f, variants: f.variants.map((v) => (v.key === key ? { ...v, ...p } : v)) }));
    clearErr(...Object.keys(p).map((k) => `variants.${i}.${k}`), 'variants');
  };

  const addVariant = () => {
    const last = form.variants[form.variants.length - 1];
    const color = last?.color ?? '';
    const size = last ? String(Math.min(Number(last.size) + 1, 46)) : '';
    patch({ variants: [...form.variants, { key: uid(), sku: color && size ? suggestSku(form.brand, form.name, color, size) : '', size, color, stock: '0', status: 'ACTIVE' }] });
    clearErr('variants');
  };

  const generate = () => {
    const colors = gen.colors.split(',').map((c) => c.trim()).filter(Boolean);
    const from = Number(gen.from);
    const to = Number(gen.to);
    if (!colors.length || from > to) return toast.warning('Nhập ít nhất một màu và khoảng size hợp lệ');
    const existingCombos = new Set(form.variants.map((v) => `${v.size}-${normalize(v.color)}`));
    const rows = [];
    colors.forEach((c) => {
      for (let s = from; s <= to; s++) {
        if (existingCombos.has(`${s}-${normalize(c)}`)) continue;
        rows.push({ key: uid(), sku: suggestSku(form.brand, form.name, c, String(s)), size: String(s), color: c, stock: gen.stock || '0', status: 'ACTIVE' });
      }
    });
    patch({ variants: [...form.variants, ...rows] });
    setGen((g) => ({ ...g, open: false, colors: '' }));
    clearErr('variants');
    toast.success(`Đã tạo ${rows.length} biến thể`);
  };

  if (isEdit && existing.loading && !existing.data) return <PageLoader label="Đang tải sản phẩm…" />;
  if (isEdit && existing.error)
    return <EmptyState title="Không tìm thấy sản phẩm" description={existing.error.message} action={<Link to="/admin/products" className="btn btn-primary">Về danh sách</Link>} />;

  const errorCount = Object.keys(errors).length;
  const totalStock = form.variants.reduce((s, v) => s + (Number(v.stock) || 0), 0);

  return (
    <div>
      <Link to="/admin/products" className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline">
        <ArrowLeft size={16} /> Danh sách sản phẩm
      </Link>
      <AdminPageHeader icon={PackagePlus} title={isEdit ? 'Chỉnh sửa sản phẩm' : 'Thêm sản phẩm mới'} description={isEdit ? form.name : 'Điền đầy đủ thông tin, hình ảnh, thuộc tính và biến thể size – màu.'} />

      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-6">
          <Section letter="A" title="Thông tin chung" description="Tên, danh mục, thương hiệu và giá bán áp dụng cho mọi biến thể.">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="Tên sản phẩm" required className="sm:col-span-2" value={form.name} maxLength={120} onChange={(e) => { patch({ name: e.target.value }); clearErr('name'); }} error={errors.name} placeholder="VD: Nike Air Force 1 '07" />
              <SelectField label="Danh mục" required value={form.categoryId} onChange={(e) => { patch({ categoryId: e.target.value }); clearErr('categoryId'); }} error={errors.categoryId} placeholder="Chọn danh mục" options={(categories.data ?? []).map((c) => ({ value: c._id, label: c.status === 'ACTIVE' ? c.name : `${c.name} (đang ẩn)` }))} />
              <TextField label="Thương hiệu" required list="brand-list" value={form.brand} onChange={(e) => { patch({ brand: e.target.value }); clearErr('brand'); }} error={errors.brand} placeholder="VD: Nike" />
              <datalist id="brand-list">{brands.data?.map((b) => <option key={b} value={b} />)}</datalist>
              <SelectField label="Giới tính" required value={form.gender} onChange={(e) => { patch({ gender: e.target.value }); clearErr('gender'); }} error={errors.gender} placeholder="Chọn giới tính" options={['MALE', 'FEMALE', 'UNISEX'].map((g) => ({ value: g, label: GENDER_LABEL[g] }))} />
              <TextField
                label="Giá bán (VND)"
                required
                inputMode="numeric"
                value={form.price ? new Intl.NumberFormat('vi-VN').format(Number(form.price.replace(/\D/g, ''))) : ''}
                onChange={(e) => { patch({ price: e.target.value.replace(/\D/g, '') }); clearErr('price'); }}
                error={errors.price}
                placeholder="VD: 2.500.000"
                right={<span className="pr-2 text-sm text-muted">₫</span>}
                hint="Tất cả biến thể dùng chung giá bán này."
              />
              <TextareaField label="Mô tả sản phẩm" required className="sm:col-span-2" rows={5} maxLength={1500} showCount value={form.description} onChange={(e) => { patch({ description: e.target.value }); clearErr('description'); }} error={errors.description} placeholder="Giới thiệu thiết kế, công nghệ và trải nghiệm khi mang…" />
            </div>
          </Section>

          <Section
            letter="C"
            title="Thuộc tính động"
            description="Mỗi danh mục có bộ thuộc tính riêng. “Chất liệu” và “Bảo quản” hiển thị ở tab Chất liệu & bảo quản."
            action={
              <div className="flex flex-wrap gap-2">
                {template && (
                  <Button
                    size="sm"
                    variant="soft"
                    icon={<Sparkles size={14} />}
                    onClick={() => {
                      const have = new Set(form.attributes.map((a) => normalize(a.name)));
                      const add = [...template, 'Chất liệu', 'Bảo quản'].filter((n) => !have.has(normalize(n))).map((name) => ({ key: uid(), name, value: '' }));
                      patch({ attributes: [...form.attributes, ...add] });
                    }}
                  >
                    Mẫu cho {categoryName}
                  </Button>
                )}
                <Button size="sm" variant="outline" icon={<Plus size={14} />} onClick={() => patch({ attributes: [...form.attributes, { key: uid(), name: '', value: '' }] })}>
                  Thêm thuộc tính
                </Button>
              </div>
            }
          >
            {form.attributes.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">Chưa có thuộc tính. {template ? `Bấm “Mẫu cho ${categoryName}” để thêm nhanh.` : 'Chọn danh mục để gợi ý thuộc tính phù hợp.'}</p>
            ) : (
              <div className="space-y-2.5">
                <div className="hidden grid-cols-[1fr_1.6fr_40px] gap-2.5 px-1 text-xs font-semibold text-muted sm:grid">
                  <span>Tên thuộc tính</span>
                  <span>Giá trị</span>
                </div>
                {form.attributes.map((a) => (
                  <div key={a.key} className="grid grid-cols-[1fr_40px] gap-2.5 sm:grid-cols-[1fr_1.6fr_40px]">
                    <input className="input input-sm" aria-label="Tên thuộc tính" placeholder="VD: Chiều cao gót" value={a.name} onChange={(e) => { patch({ attributes: form.attributes.map((x) => (x.key === a.key ? { ...x, name: e.target.value } : x)) }); clearErr('attributes'); }} />
                    <input className="input input-sm col-start-1 sm:col-start-auto" aria-label="Giá trị thuộc tính" placeholder="VD: 7 cm" value={a.value} onChange={(e) => { patch({ attributes: form.attributes.map((x) => (x.key === a.key ? { ...x, value: e.target.value } : x)) }); clearErr('attributes'); }} />
                    <button type="button" onClick={() => patch({ attributes: form.attributes.filter((x) => x.key !== a.key) })} className="row-start-1 flex h-[38px] w-10 items-center justify-center rounded-lg text-muted transition hover:bg-danger-soft hover:text-danger sm:row-start-auto" aria-label="Xóa thuộc tính">
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            {errors.attributes && <p className="mt-2 flex items-center gap-1.5 text-[13px] text-danger"><AlertCircle size={14} /> {errors.attributes}</p>}
          </Section>

          <Section
            id="variants"
            letter="D"
            title="Biến thể sản phẩm"
            description={`${form.variants.length} biến thể · tổng tồn ${totalStock} · SKU phải duy nhất, không trùng cặp size – màu.`}
            action={
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="soft" icon={<Wand2 size={14} />} onClick={() => setGen((g) => ({ ...g, open: !g.open }))}>
                  Tạo nhanh
                </Button>
                <Button size="sm" icon={<Plus size={14} />} onClick={addVariant}>
                  Thêm biến thể
                </Button>
              </div>
            }
          >
            {gen.open && (
              <div className="mb-4 grid animate-fade-in gap-3 rounded-xl bg-cream p-4 sm:grid-cols-[1.6fr_repeat(3,1fr)_auto] sm:items-end">
                <TextField compact label="Màu sắc (phân cách bằng dấu phẩy)" placeholder="Trắng, Đen" value={gen.colors} onChange={(e) => setGen((g) => ({ ...g, colors: e.target.value }))} list="color-list" />
                <SelectField compact label="Từ size" value={gen.from} onChange={(e) => setGen((g) => ({ ...g, from: e.target.value }))} options={EU_SIZES.map((s) => ({ value: s, label: String(s) }))} />
                <SelectField compact label="Đến size" value={gen.to} onChange={(e) => setGen((g) => ({ ...g, to: e.target.value }))} options={EU_SIZES.map((s) => ({ value: s, label: String(s) }))} />
                <TextField compact label="Tồn kho mặc định" inputMode="numeric" value={gen.stock} onChange={(e) => setGen((g) => ({ ...g, stock: e.target.value.replace(/\D/g, '') }))} />
                <Button size="sm" onClick={generate} className="h-[38px]">
                  Tạo
                </Button>
              </div>
            )}
            <datalist id="color-list">{Object.keys(COLOR_SWATCH).map((c) => <option key={c} value={c} />)}</datalist>
            {errors.variants && (
              <p className="mb-3 flex items-center gap-1.5 rounded-lg bg-danger-soft px-3 py-2 text-[13px] text-danger" role="alert">
                <AlertCircle size={14} /> {errors.variants}
              </p>
            )}
            {form.variants.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">Chưa có biến thể nào. Bấm “Thêm biến thể” hoặc “Tạo nhanh”.</p>
            ) : (
              <div className="scrollbar-thin -mx-5 overflow-x-auto px-5 sm:-mx-6 sm:px-6">
                <table className="w-full min-w-[680px] text-sm">
                  <thead>
                    <tr className="text-left text-xs font-semibold text-muted">
                      <th className="pb-2 font-semibold">SKU</th>
                      <th className="w-[96px] pb-2 font-semibold">Size EU</th>
                      <th className="w-[170px] pb-2 font-semibold">Màu sắc</th>
                      <th className="w-[96px] pb-2 font-semibold">Tồn kho</th>
                      <th className="w-[84px] pb-2 font-semibold">Hoạt động</th>
                      <th className="w-[40px] pb-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {form.variants.map((v, i) => {
                      const e = (k) => errors[`variants.${i}.${k}`];
                      return (
                        <tr key={v.key} className="align-top">
                          <td className="py-1.5 pr-2">
                            <div className="relative">
                              <input className="input input-sm pr-9 font-mono text-xs uppercase" aria-label={`SKU biến thể ${i + 1}`} aria-invalid={!!e('sku') || undefined} value={v.sku} onChange={(ev) => updateVariant(v.key, { sku: ev.target.value.toUpperCase() }, i)} placeholder="VD: NK-AF1-WHT-38" />
                              <button type="button" title="Tạo SKU tự động" aria-label="Tạo SKU tự động" onClick={() => updateVariant(v.key, { sku: suggestSku(form.brand, form.name, v.color, v.size) }, i)} className="absolute top-1/2 right-1.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-muted hover:bg-cream hover:text-primary">
                                <Wand2 size={13} />
                              </button>
                            </div>
                            {e('sku') && <p className="mt-1 text-xs text-danger">{e('sku')}</p>}
                          </td>
                          <td className="py-1.5 pr-2">
                            <select className="input input-sm" aria-label={`Size biến thể ${i + 1}`} aria-invalid={!!e('size') || undefined} value={v.size} onChange={(ev) => updateVariant(v.key, { size: ev.target.value }, i)}>
                              <option value="">—</option>
                              {EU_SIZES.map((s) => (
                                <option key={s} value={s}>{s}</option>
                              ))}
                            </select>
                            {e('size') && <p className="mt-1 text-xs text-danger">{e('size')}</p>}
                          </td>
                          <td className="py-1.5 pr-2">
                            <div className="relative">
                              <span className="absolute top-1/2 left-2.5 -translate-y-1/2"><ColorSwatch color={v.color} size={14} /></span>
                              <input className="input input-sm pl-8" list="color-list" aria-label={`Màu biến thể ${i + 1}`} aria-invalid={!!e('color') || undefined} value={v.color} onChange={(ev) => updateVariant(v.key, { color: ev.target.value }, i)} placeholder="VD: Trắng" />
                            </div>
                            {e('color') && <p className="mt-1 text-xs text-danger">{e('color')}</p>}
                          </td>
                          <td className="py-1.5 pr-2">
                            <input className="input input-sm text-right tabular-nums" inputMode="numeric" aria-label={`Tồn kho biến thể ${i + 1}`} aria-invalid={!!e('stock') || undefined} value={v.stock} onChange={(ev) => updateVariant(v.key, { stock: ev.target.value.replace(/[^\d-]/g, '') }, i)} />
                            {e('stock') && <p className="mt-1 text-xs text-danger">{e('stock')}</p>}
                          </td>
                          <td className="py-2.5 pr-2">
                            <Switch size="sm" checked={v.status === 'ACTIVE'} onChange={(c) => updateVariant(v.key, { status: c ? 'ACTIVE' : 'INACTIVE' }, i)} />
                          </td>
                          <td className="py-1.5">
                            <button type="button" onClick={() => { patch({ variants: form.variants.filter((x) => x.key !== v.key) }); setErrors({}); }} className="flex h-[38px] w-10 items-center justify-center rounded-lg text-muted transition hover:bg-danger-soft hover:text-danger" aria-label={`Xóa biến thể ${v.sku || i + 1}`}>
                              <Trash2 size={15} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Section>
        </div>

        <div className="space-y-6 xl:sticky xl:top-6 xl:self-start">
          <section className="card p-5">
            <h2 className="mb-4 font-semibold">Trạng thái</h2>
            <Switch checked={form.status === 'ACTIVE'} onChange={(v) => { patch({ status: v ? 'ACTIVE' : 'INACTIVE' }); clearErr('variants'); }} label={form.status === 'ACTIVE' ? 'Đang bán' : 'Ngừng bán'} description="Sản phẩm đang bán cần ít nhất một biến thể hoạt động." />
          </section>

          <Section letter="B" title="Hình ảnh sản phẩm" description="Ảnh đầu tiên là ảnh đại diện. Tải lên hoặc dán URL.">
            <FormField error={errors.images || imageError}>
              {form.images.length > 0 && (
                <div className="mb-3 grid grid-cols-3 gap-2">
                  {form.images.map((src, i) => (
                    <div key={src.slice(0, 64) + i} className={cn('group relative aspect-square overflow-hidden rounded-xl bg-cream ring-1', i === 0 ? 'ring-2 ring-primary' : 'ring-line')}>
                      <img src={resolveImage(src)} alt={`Ảnh ${i + 1}`} className="h-full w-full object-cover" />
                      {i === 0 && <span className="absolute bottom-1 left-1 rounded-md bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-white">Đại diện</span>}
                      <div className="absolute inset-0 flex items-start justify-end gap-1 bg-black/0 p-1 opacity-0 transition group-hover:bg-black/20 group-hover:opacity-100 focus-within:opacity-100">
                        {i > 0 && (
                          <button type="button" onClick={() => patch({ images: [src, ...form.images.filter((_, j) => j !== i)] })} className="rounded-md bg-white p-1 text-primary shadow" aria-label="Đặt làm ảnh đại diện" title="Đặt làm ảnh đại diện">
                            <Star size={12} />
                          </button>
                        )}
                        <button type="button" onClick={() => patch({ images: form.images.filter((_, j) => j !== i) })} className="rounded-md bg-white p-1 text-danger shadow" aria-label="Xóa ảnh" title="Xóa ảnh">
                          <X size={12} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }}
                className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line px-4 py-6 text-center transition hover:border-primary hover:bg-mint/20"
              >
                <ImagePlus size={24} className="text-primary" />
                <span className="text-sm font-semibold text-ink">Tải ảnh lên</span>
                <span className="text-xs text-muted">Kéo thả hoặc bấm để chọn · JPG, PNG ≤ 5MB</span>
              </button>
              <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => addFiles(e.target.files)} />
              <div className="mt-3 flex gap-2">
                <div className="relative flex-1">
                  <Link2 size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
                  <input className="input input-sm pl-9" placeholder="https://… hoặc /images/…" aria-label="URL hình ảnh" value={imageUrl} onChange={(e) => { setImageUrl(e.target.value); setImageError(''); }} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addUrl())} />
                </div>
                <Button size="sm" variant="outline" onClick={addUrl} disabled={!imageUrl.trim()}>
                  Thêm
                </Button>
              </div>
            </FormField>
          </Section>
        </div>
      </div>

      <div className="sticky bottom-0 z-20 -mx-4 mt-6 border-t border-line bg-white/90 px-4 py-3.5 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className={cn('text-sm', errorCount ? 'text-danger' : 'text-muted')}>{errorCount ? `Có ${errorCount} lỗi cần sửa trước khi lưu` : 'Kiểm tra kỹ thông tin trước khi lưu.'}</p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => navigate('/admin/products')} disabled={saving}>
              Hủy
            </Button>
            <Button onClick={save} loading={saving}>
              {isEdit ? 'Lưu thay đổi' : 'Tạo sản phẩm'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
