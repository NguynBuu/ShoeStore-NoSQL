import { useEffect, useState } from 'react';
import { REVIEW_MAX_LENGTH } from '@/constants';
import { reviewService } from '@/services/reviewService';
import { ApiError } from '@/services/ApiError';
import { useToast } from '@/context/ToastContext';
import { formatDate, resolveImage, handleImageError } from '@/utils/format';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import { RatingInput } from '@/components/ui/RatingStars';
import { FormField, SelectField, TextareaField } from '@/components/ui/Field';
export default function ReviewFormModal({ open, onClose, product, orders = [], review, onSaved }) {
  const toast = useToast();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [orderId, setOrderId] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setRating(review?.rating ?? 0);
    setComment(review?.comment ?? '');
    setOrderId(orders[0]?.orderId ?? '');
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, review?._id]);

  const submit = async () => {
    if (saving) return;
    const e = {};
    if (!rating) e.rating = 'Vui lòng chọn số sao';
    if (comment.trim().length < 10) e.comment = 'Nội dung đánh giá tối thiểu 10 ký tự';
    if (comment.length > REVIEW_MAX_LENGTH) e.comment = `Tối đa ${REVIEW_MAX_LENGTH} ký tự`;
    if (!review && !orderId) e.orderId = 'Vui lòng chọn đơn hàng';
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      if (review) await reviewService.update(review._id, { rating, comment });
      else await reviewService.create({ productId: product._id, orderId, rating, comment });
      toast.success(review ? 'Đã cập nhật đánh giá' : 'Cảm ơn bạn đã đánh giá!', review ? undefined : 'Đánh giá của bạn đã được đăng.');
      onSaved?.();
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors) setErrors(err.fieldErrors);
      toast.error('Không thể lưu đánh giá', err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !saving && onClose()}
      title={review ? 'Chỉnh sửa đánh giá' : 'Đánh giá sản phẩm'}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Hủy
          </Button>
          <Button onClick={submit} loading={saving} disabled={!review && !orders.length}>
            {review ? 'Lưu thay đổi' : 'Gửi đánh giá'}
          </Button>
        </>
      }
    >
      <div className="mb-5 flex items-center gap-3 rounded-xl bg-cream p-3">
        <img src={resolveImage(product.image)} onError={handleImageError} alt="" className="h-14 w-14 rounded-lg object-cover" />
        <div className="min-w-0">
          <p className="line-clamp-2 text-sm font-semibold text-ink">{product.name}</p>
          {review?.orderCode && <p className="text-xs text-muted">Đơn hàng {review.orderCode}</p>}
        </div>
      </div>
      <div className="space-y-5">
        {!review && orders.length > 1 && (
          <SelectField
            label="Đơn hàng đã mua"
            required
            value={orderId}
            onChange={(e) => setOrderId(e.target.value)}
            error={errors.orderId}
            options={orders.map((o) => ({ value: o.orderId, label: `${o.orderCode} · hoàn thành ${formatDate(o.completedAt)}` }))}
          />
        )}
        <FormField label="Mức độ hài lòng" required error={errors.rating}>
          <RatingInput
            value={rating}
            onChange={(v) => {
              setRating(v);
              setErrors((x) => ({ ...x, rating: '' }));
            }}
          />
        </FormField>
        <TextareaField
          label="Nhận xét của bạn"
          required
          rows={5}
          maxLength={REVIEW_MAX_LENGTH}
          showCount
          placeholder="Chia sẻ cảm nhận về chất liệu, form dáng, độ êm và size giày…"
          value={comment}
          error={errors.comment}
          onChange={(e) => {
            setComment(e.target.value);
            setErrors((x) => ({ ...x, comment: '' }));
          }}
        />
      </div>
    </Modal>
  );
}
