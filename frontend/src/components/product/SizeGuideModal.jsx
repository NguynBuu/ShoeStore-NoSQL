import Modal from '@/components/ui/Modal';

const ROWS = [
  [35, '22,5', '4'],
  [36, '23,0', '5'],
  [37, '23,5', '6'],
  [38, '24,0', '6,5'],
  [39, '24,5', '7'],
  [40, '25,0', '7,5'],
  [41, '25,5', '8'],
  [42, '26,5', '8,5'],
  [43, '27,0', '9,5'],
  [44, '28,0', '10'],
  [45, '28,5', '11'],
];

export default function SizeGuideModal({ open, onClose }) {
  return (
    <Modal open={open} onClose={onClose} title="Hướng dẫn chọn size" description="Đo chiều dài bàn chân để chọn size EU phù hợp nhất.">
      <ol className="mb-5 space-y-2 text-sm text-ink">
        <li className="flex gap-3">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-mint text-xs font-bold text-primary">1</span>
          Đặt bàn chân lên tờ giấy trắng, gót chân chạm sát tường.
        </li>
        <li className="flex gap-3">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-mint text-xs font-bold text-primary">2</span>
          Đánh dấu điểm dài nhất của ngón chân và đo khoảng cách đến tường (cm).
        </li>
        <li className="flex gap-3">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-mint text-xs font-bold text-primary">3</span>
          Đối chiếu với bảng dưới đây. Nếu chân bè hoặc nằm giữa hai size, hãy chọn size lớn hơn.
        </li>
      </ol>
      <div className="overflow-hidden rounded-xl border border-line">
        <table className="table-base text-center">
          <thead>
            <tr>
              <th className="text-center">Size EU</th>
              <th className="text-center">Chiều dài chân (cm)</th>
              <th className="text-center">Size US</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map(([eu, cm, us]) => (
              <tr key={eu}>
                <td className="font-semibold">{eu}</td>
                <td>{cm}</td>
                <td className="text-muted">{us}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}
