import React, { useState } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  Upload,
  FileText,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  ArrowRight,
  Copy,
  Check,
  Printer,
  FileCheck,
  RefreshCw,
  Info,
  Lock,
  Scale,
  Award
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { Button } from '../ui/Button';

interface AiReviewModeProps {
  initialContent?: string;
  onAskAi: (query: string) => void;
  onOpenAuth?: (mode?: 'login' | 'register') => void;
  isDarkMode?: boolean;
}

export const AiReviewMode: React.FC<AiReviewModeProps> = ({ 
  initialContent = '', 
  onAskAi, 
  onOpenAuth,
  isDarkMode = false
}) => {
  const { isAuthenticated } = useAuth();
  const [content, setContent] = useState(initialContent);
  const [documentType, setDocumentType] = useState('Hợp đồng / Văn bản pháp lý');
  const [isLoading, setIsLoading] = useState(false);
  const [reviewResult, setReviewResult] = useState<any | null>(null);
  const [copied, setCopied] = useState(false);

  React.useEffect(() => {
    if (initialContent) {
      setContent(initialContent);
    }
  }, [initialContent]);

  const [selectedGroup, setSelectedGroup] = useState<string>('ALL');

  const sampleTemplates = [
    {
      group: 'Dân sự',
      lawTag: 'BLDS 2015',
      name: '1. HĐ Mua bán xe (Chủ thể 16 tuổi)',
      desc: 'Người chưa thành niên tự ý bán xe không có cha mẹ đồng ý',
      content: `CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
Độc lập - Tự do - Hạnh phúc

HỢP ĐỒNG MUA BÁN XE MÁY
Bên bán (Bên A): Nguyễn Văn Nam, sinh năm 2010 (hiện 16 tuổi), CCCD số: 048210001234.
Bên mua (Bên B): Trần Văn Bình, sinh năm 1995.

Điều 1: Bên A đồng ý bán chiếc xe máy Honda Wave thuộc quyền sở hữu của mình cho Bên B với giá 18.000.000 VNĐ.
Điều 2: Bên A tự chịu trách nhiệm ký giấy bán xe mà không cần sự đồng ý hay chữ ký của cha mẹ hay người đại diện theo pháp luật.
Điều 3: Nếu một bên hủy hợp đồng thì phải chịu phạt hợp đồng 50% giá trị hợp đồng.`
    },
    {
      group: 'Dân sự',
      lawTag: 'BLDS & BLHS',
      name: '2. Giấy vay tiền (Lãi nặng 60%/năm)',
      desc: 'Thỏa thuận lãi suất vượt trần 20%/năm & thu giữ giấy tờ gốc',
      content: `GIẤY VAY TIỀN MẶT
Bên cho vay (Bên A): Ông Hoàng Văn K.
Bên vay (Bên B): Bà Lê Thị M.

Điều 1: Bên A cho Bên B vay số tiền 200.000.000 VNĐ trong thời hạn 06 tháng.
Điều 2: Lãi suất vay hai bên thỏa thuận là 5%/tháng (tương đương 60%/năm), trả lãi vào ngày mùng 5 hằng tháng.
Điều 3: Để làm tin, Bên B phải giao nộp bản chính CCCD và bản chính Giấy chứng nhận quyền sử dụng đất cho Bên A cất giữ.`
    },
    {
      group: 'Đất đai',
      lawTag: 'Luật Đất đai 2024',
      name: '3. Mua bán đất giấy tay (Không công chứng)',
      desc: 'Vi phạm điều kiện có hiệu lực về hình thức chuyển nhượng QSDĐ',
      content: `GIẤY VIẾT TAY CHUYỂN NHƯỢNG QUYỀN SỬ DỤNG ĐẤT
Bên chuyển nhượng (Bên A): Ông Phan Văn T.
Bên nhận chuyển nhượng (Bên B): Anh Đặng Quốc H.

Điều 1: Bên A chuyển nhượng cho Bên B thửa đất số 45, tờ bản đồ số 12 diện tích 100m2 với giá 1.500.000.000 VNĐ.
Điều 2: Hai bên thống nhất lập giấy viết tay có chữ ký làm bằng chứng, không cần công chứng hoặc chứng thực tại cơ quan có thẩm quyền để tiết kiệm thời gian.`
    },
    {
      group: 'Đất đai',
      lawTag: 'BLDS & BLHS',
      name: '4. HĐ Chuyển nhượng "hai giá" trốn thuế',
      desc: 'Giao dịch giả tạo Điều 124 BLDS & rủi ro Tội trốn thuế Điều 200',
      content: `THỎA THUẬN PHỤ LỤC MUA BÁN NHÀ ĐẤT (NỘI BỘ)
Bên bán: Ông Trần Đình P — Bên mua: Bà Nguyễn Thu H.

Điều 1: Giá chuyển nhượng thực tế căn nhà tại quận Hải Châu là 4.500.000.000 VNĐ.
Điều 2: Nhằm giảm thuế thu nhập cá nhân và lệ phí trước bạ, hai bên thống nhất ký hợp đồng hai giá: trên hợp đồng công chứng chỉ ghi thấp hơn giá thực là 1.200.000.000 VNĐ.`
    },
    {
      group: 'Lao động',
      lawTag: 'BLLĐ 2019',
      name: '5. HĐ Thử việc (Giữ bằng gốc & lương 70%)',
      desc: 'Vi phạm điều cấm giữ văn bằng gốc, quá ngày thử việc & ép lương',
      content: `HỢP ĐỒNG LAO ĐỘNG THỬ VIỆC
Công ty TNHH Công nghệ Alpha và Ông Lê Văn Cường thỏa thuận:
Điều 1: Vị trí công việc: Nhân viên Lập trình phần mềm (trình độ Đại học).
Điều 2: Thời gian thử việc là 90 ngày (03 tháng). Mức lương thử việc bằng 70% lương chính thức.
Điều 3: Người lao động có nghĩa vụ nộp và để Phòng Nhân sự giữ bản chính Bằng tốt nghiệp Đại học và giữ CCCD bản gốc trong suốt thời gian làm việc.`
    },
    {
      group: 'Lao động',
      lawTag: 'BLLĐ 2019',
      name: '6. Quyết định sa thải (Đang nuôi con nhỏ)',
      desc: 'Sa thải trái luật vì đi muộn đối với lao động nữ nuôi con < 12 tháng',
      content: `QUYẾT ĐỊNH KỶ LUẬT SA THẢI
Giám đốc Công ty Cổ phần Thương mại X quyết định:
Điều 1: Áp dụng quyết định kỷ luật sa thải ngay lập tức đối với bà Nguyễn Thị Lan (Nhân viên kế toán, hiện đang nuôi con 08 tháng tuổi, tức dưới 12 tháng tuổi).
Điều 2: Lý do sa thải: Trong tháng 10/2026 bà Lan đã đi làm muộn 03 buổi sáng liên tiếp làm ảnh hưởng tác phong công sở.`
    },
    {
      group: 'Dân sự',
      lawTag: 'Luật Nhà ở & BLDS',
      name: '7. HĐ Thuê trọ (Tự ý cắt điện nước)',
      desc: 'Tự ý cưỡng chế khóa cửa thu hồi tài sản & phạt 500%',
      content: `HỢP ĐỒNG THUÊ NHÀ TRỌ
Bên cho thuê (Bên A) và Bên thuê (Bên B) thỏa thuận:
Điều 1: Thuê phòng trọ số 302, thời hạn 12 tháng, giá thuê 4.000.000 đ/tháng.
Điều 2: Bên B chậm trả tiền nhà quá 03 ngày thì Bên A được toàn quyền tự ý cắt điện, cắt nước và khóa cửa đơn phương thu hồi ngay tài sản mà không cần báo trước.
Điều 3: Phạt hợp đồng chậm nộp tiền nhà bằng 500% giá trị tiền thuê tháng đó.`
    },
    {
      group: 'Hôn nhân',
      lawTag: 'Luật HNGĐ 2014',
      name: '8. Cam kết hôn nhân (Tảo hôn & cấm thăm con)',
      desc: 'Vi phạm độ tuổi kết hôn nam 20 tuổi & cấm quyền thăm nom con',
      content: `BẢN CAM KẾT HÔN NHÂN VÀ NUÔI CON
Anh Lê Minh Quân (sinh ngày 10/05/2007 — hiện nam 19 tuổi 6 tháng) và chị Võ Thị Hoa (18 tuổi) lập văn bản thỏa thuận kết hôn:
Điều 1: Hai bên tự nguyện tổ chức lễ cưới và chung sống từ tháng 11/2026.
Điều 2: Nếu sau này ly hôn, bên không trực tiếp nuôi con bị cấm thăm nom con vĩnh viễn dưới mọi hình thức.`
    },
    {
      group: 'Hành chính',
      lawTag: 'Luật XLVPHC',
      name: '9. Quyết định phạt VPHC (Học sinh 13 tuổi)',
      desc: 'Phạt tiền sai độ tuổi chịu TNHC & tạm giữ xe không biên bản',
      content: `QUYẾT ĐỊNH XỬ PHẠT VI PHẠM HÀNH CHÍNH
Căn cứ kết quả tuần tra trật tự giao thông:
Điều 1: Xử phạt vi phạm hành chính bằng hình thức phạt tiền 1.500.000 đồng đối với em Trần Gia Bảo (sinh năm 2013 — hiện 13 tuổi, học sinh lớp 8) về hành vi điều khiển xe đạp điện không đội mũ bảo hiểm.
Điều 2: Tạm giữ xe đạp điện tại trụ sở trong 07 ngày, do bận ca trực nên cán bộ thực hiện tạm giữ xe không lập biên bản.`
    },
    {
      group: 'Hành chính',
      lawTag: 'Luật PCTN 2018',
      name: '10. Đề xuất chi quà tặng cán bộ thẩm định',
      desc: 'Vi phạm điều cấm tặng/nhận quà công vụ liên quan cấp phép',
      content: `TỜ TRÌNH PHÊ DUYỆT CHI PHÍ ĐỐI NGOẠI DỰ ÁN
Kính gửi: Ban Giám đốc Công ty Bất động sản Sao Mai.
Hiện nay hồ sơ xin cấp phép xây dựng Dự án Khu đô thị X đang do Ông Nguyễn Văn D — Trưởng phòng Thẩm định trực tiếp thụ lý giải quyết.
Phòng Dự án đề xuất xuất quỹ 85.000.000 VNĐ mua 01 đồng hồ cao cấp làm quà tri ân biếu tặng riêng Ông D để hồ sơ sớm được ký duyệt.`
    },
    {
      group: 'Tự luận SV',
      lawTag: 'Barem Thừa kế',
      name: '11. Bài làm SV: Chia thừa kế sót Điều 644 & 651',
      desc: 'Loại bỏ bố đẻ khỏi hàng 1 & quên 2/3 suất bắt buộc của con 10 tuổi',
      content: `BÀI LÀM TỰ LUẬN MÔN PHÁP LUẬT ĐẠI CƯƠNG
Đề bài: Ông A có tài sản riêng 1,2 tỷ đồng, có vợ B, con C (22 tuổi), con D (con 10 tuổi) và bố đẻ E. Ông A lập di chúc để lại toàn bộ cho người bạn M. Trường hợp không có di chúc và có di chúc chia thế nào?

Bài giải của sinh viên:
1. Nếu chia thừa kế theo pháp luật: Tài sản chia cho vợ B và hai con C, D. Bố đẻ E đã già nên không được hưởng thừa kế.
2. Nếu chia theo di chúc: Vì ông A để lại toàn bộ cho bạn M nên M hưởng trọn 1,2 tỷ đồng, vợ B và con 10 tuổi không được nhận đồng nào.`
    },
    {
      group: 'Tự luận SV',
      lawTag: 'Barem Hình sự',
      name: '12. Bài làm SV: Sai tuổi TNHS 15 tuổi & Phòng vệ',
      desc: 'Kết luận sai tuổi chịu TNHS Điều 12 & nhầm lẫn phòng vệ chính đáng',
      content: `BÀI LÀM TỰ LUẬN MÔN PHÁP LUẬT ĐẠI CƯƠNG
Đề bài: Em K (15 tuổi) lén lấy trộm chiếc xe đạp trị giá 5 triệu đồng của anh P rồi bỏ chạy. Khi K đang bỏ chạy tay không cách 50m, P cầm dao đuổi theo chém K trọng thương 35%. Xác định trách nhiệm hình sự của K và P.

Bài giải của sinh viên:
1. Đối với K: K đã 15 tuổi và trộm cắp tài sản trị giá 5 triệu đồng (trên 2 triệu) nên K bắt buộc phải chịu trách nhiệm hình sự về Tội trộm cắp tài sản.
2. Đối với P: Do K ăn trộm xe của P trước nên việc P đuổi theo chém K khi K đang bỏ chạy được miễn tội vì phòng vệ chính đáng.`
    }
  ];

  const templateGroups = ['ALL', 'Dân sự', 'Lao động', 'Đất đai', 'Hôn nhân', 'Hành chính', 'Tự luận SV'];
  const visibleTemplates =
    selectedGroup === 'ALL'
      ? sampleTemplates
      : sampleTemplates.filter((t) => t.group === selectedGroup);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      if (text) {
        if (text.startsWith('PK\x03\x04')) {
          setContent('⚠️ File .docx dạng nén nhị phân cần được sao chép (Copy & Paste) nội dung văn bản trực tiếp vào ô này hoặc lưu dưới dạng .txt / .md để hệ thống phân tích chính xác từng điều khoản.');
          return;
        }
        setContent(text);
      }
    };
    reader.readAsText(file);
  };

  const handleStartReview = async () => {
    if (!isAuthenticated) {
      onOpenAuth?.('login');
      return;
    }
    if (!content.trim()) return;
    setIsLoading(true);
    setReviewResult(null);

    try {
      const res = await api.reviewDocument(content.trim(), documentType);
      if (res.success) {
        setReviewResult(res);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyReport = () => {
    if (!reviewResult) return;
    const reportText = `BÁO CÁO RÀ SOÁT PHÁP LÝ - CHATBOT HỖ TRỢ PHÁP LUẬT ĐẠI CƯƠNG
Điểm an toàn: ${reviewResult.score}/100 (Mức rủi ro: ${reviewResult.riskLevel.toUpperCase()})
Tổng số vấn đề phát hiện: ${reviewResult.totalIssues}

CHI TIẾT VẤN ĐỀ:
${reviewResult.issues
  .map(
    (issue: any, i: number) =>
      `[${i + 1}] ${issue.category} (${issue.severity.toUpperCase()})\n` +
      `- Điều khoản: "${issue.clauseText}"\n` +
      `- Phân tích: ${issue.description}\n` +
      `- Căn cứ: ${issue.legalBasis}\n` +
      `- Kiến nghị sửa đổi: ${issue.recommendation}\n`
  )
  .join('\n')}
`;
    navigator.clipboard.writeText(reportText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* =========================================================================
          1. HERO BANNER: Contract / Legal Review (Bright & Luminous)
          ========================================================================= */}
      <div className={`relative rounded-3xl overflow-hidden border shadow-sm transition-all ${
        isDarkMode 
          ? 'border-[#272967] bg-[#100e2f]' 
          : 'border-slate-200 bg-gradient-to-r from-amber-50/70 via-white to-slate-50'
      }`}>
        {/* Background Overlay */}
        <div className="absolute inset-0 z-0">
          <img
            src="https://images.unsplash.com/photo-1450133064473-71024230f91b?auto=format&fit=crop&w=1600&q=80"
            alt="Contract and Legal Signature"
            className={`w-full h-full object-cover object-center filter ${
              isDarkMode ? 'brightness-[0.25] contrast-125' : 'brightness-[0.95] opacity-20'
            }`}
          />
          <div className={`absolute inset-0 ${
            isDarkMode 
              ? 'bg-gradient-to-r from-[#100e2f] via-[#100e2f]/92 to-[#181818]/85' 
              : 'bg-gradient-to-r from-white/90 via-white/80 to-amber-50/60'
          }`} />
        </div>

        <div className="relative z-10 p-6 sm:p-10 lg:p-12 space-y-4 max-w-4xl">
          {/* Eyebrow */}
          <div className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold tracking-wide backdrop-blur-md border ${
            isDarkMode 
              ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-800' 
              : 'bg-amber-100 text-[#b25e00] border-amber-200'
          }`}>
            <ShieldAlert className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>TÍNH NĂNG MỚI: RÀ SOÁT VĂN BẢN &amp; HỢP ĐỒNG</span>
          </div>

          <h1 className={`text-2xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-tight ${
            isDarkMode ? 'text-white' : 'text-slate-900'
          }`}>
            Rà soát Lỗi Pháp lý, Đối chiếu Rủi ro &amp; Barem Chuẩn
          </h1>

          <p className={`text-sm sm:text-base leading-relaxed max-w-3xl ${
            isDarkMode ? 'text-slate-300' : 'text-slate-600'
          }`}>
            Hỗ trợ sinh viên và người dùng tải lên hợp đồng, văn bản thỏa thuận hoặc bài làm tự luận. Hệ thống tự động quét các điều khoản vi phạm điều cấm, nguy cơ vô hiệu và đề xuất giải pháp sửa đổi chuẩn xác.
          </p>

          {/* Feature Badges */}
          <div className="pt-2 flex flex-wrap items-center gap-3 text-xs">
            <span className={`px-3 py-1.5 rounded-xl border flex items-center gap-1.5 font-semibold ${
              isDarkMode 
                ? 'bg-white/10 text-slate-200 border-white/10' 
                : 'bg-white text-slate-700 border-slate-200 shadow-xs'
            }`}>
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              Chấm điểm an toàn pháp lý
            </span>
            <span className={`px-3 py-1.5 rounded-xl border flex items-center gap-1.5 font-semibold ${
              isDarkMode 
                ? 'bg-white/10 text-slate-200 border-white/10' 
                : 'bg-white text-slate-700 border-slate-200 shadow-xs'
            }`}>
              <AlertTriangle className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              Nhận diện nguy cơ vô hiệu
            </span>
            <span className={`px-3 py-1.5 rounded-xl border flex items-center gap-1.5 font-semibold ${
              isDarkMode 
                ? 'bg-white/10 text-slate-200 border-white/10' 
                : 'bg-white text-slate-700 border-slate-200 shadow-xs'
            }`}>
              <Award className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              Kiến nghị điều khoản sửa đổi
            </span>
          </div>
        </div>
      </div>

      {/* Mandatory Login Notice if not authenticated */}
      {!isAuthenticated && (
        <div className={`p-8 rounded-3xl border text-center space-y-4 shadow-sm relative overflow-hidden ${
          isDarkMode 
            ? 'bg-[#100e2f] border-[#ffa000]/40' 
            : 'bg-amber-50/60 border-amber-200'
        }`}>
          <div className="w-14 h-14 rounded-2xl bg-amber-100 text-[#b25e00] border border-amber-200 flex items-center justify-center mx-auto shadow-xs">
            <Lock className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h3 className={`text-lg font-bold ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>
              Yêu cầu Đăng nhập để sử dụng tính năng Rà soát
            </h3>
            <p className={`text-xs sm:text-sm max-w-md mx-auto ${isDarkMode ? 'text-slate-300' : 'text-slate-600'}`}>
              Bạn cần đăng nhập tài khoản để đối chiếu và rà soát lỗi pháp lý hợp đồng. Miễn phí 30 lượt rà soát &amp; hỏi đáp mỗi tháng!
            </p>
          </div>
          <div className="pt-2 flex justify-center gap-3">
            <Button
              onClick={() => onOpenAuth?.('login')}
              className="bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white font-bold px-6 py-2.5 rounded-xl text-sm shadow-md cursor-pointer"
            >
              Đăng nhập ngay
            </Button>
          </div>
        </div>
      )}

      {/* Main Workspace Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Input and Upload (5 Cols) */}
        <div className="lg:col-span-5 space-y-5">
          <div className={`p-6 rounded-3xl border shadow-sm space-y-5 ${
            isDarkMode ? 'bg-[#100e2f] border-[#272967]' : 'bg-white border-slate-200'
          }`}>
            <div className="flex items-center justify-between">
              <label className={`text-sm font-bold flex items-center gap-2 ${
                isDarkMode ? 'text-white' : 'text-slate-900'
              }`}>
                <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Nội dung văn bản cần rà soát</span>
              </label>

              {/* Upload file button */}
              <label className={`cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                isDarkMode 
                  ? 'bg-white/10 hover:bg-white/15 text-slate-200 border-white/10' 
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
              }`}>
                <Upload className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Tải file (.txt)</span>
                <input
                  type="file"
                  accept=".txt,.md,.doc,.docx"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            <textarea
              rows={12}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Dán nội dung hợp đồng, điều khoản thỏa thuận hoặc bài làm tự luận cần kiểm tra vào đây..."
              className={`w-full p-4 rounded-2xl border text-xs sm:text-sm focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 transition-all font-mono leading-relaxed ${
                isDarkMode 
                  ? 'bg-[#181818] border-[#272967] text-slate-100 placeholder:text-slate-500' 
                  : 'bg-slate-50/70 border-slate-200 text-slate-900 placeholder:text-slate-400'
              }`}
            />

            {/* Quick Template Picker — 12 Mẫu phủ đủ các Ngành luật & Dạng vi phạm */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className={`text-xs font-bold ${isDarkMode ? 'text-slate-300' : 'text-slate-700'}`}>
                  Mẫu văn bản, Hợp đồng &amp; Bài tập theo từng ngành luật ({sampleTemplates.length} mẫu):
                </span>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {templateGroups.map((grp) => {
                  const isActive = selectedGroup === grp;
                  return (
                    <button
                      key={grp}
                      type="button"
                      onClick={() => setSelectedGroup(grp)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-blue-700 text-white border-blue-700'
                          : isDarkMode
                          ? 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                          : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200/80 hover:text-slate-900'
                      }`}
                    >
                      {grp === 'ALL' ? `Tất cả (${sampleTemplates.length})` : grp}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[290px] overflow-y-auto pr-1">
                {visibleTemplates.map((tpl, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setContent(tpl.content);
                      setDocumentType(tpl.name);
                    }}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer group ${
                      documentType === tpl.name
                        ? isDarkMode
                          ? 'bg-blue-950/40 border-blue-500'
                          : 'bg-blue-50/70 border-blue-600'
                        : isDarkMode
                        ? 'bg-slate-900 hover:border-blue-500 border-slate-800'
                        : 'bg-slate-50 hover:bg-blue-50/40 hover:border-blue-500 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5 mb-1">
                      <span
                        className={`text-xs font-semibold px-2 py-0.5 rounded-md border ${
                          isDarkMode
                            ? 'bg-slate-800 text-blue-300 border-slate-700'
                            : 'bg-white text-blue-700 border-blue-200'
                        }`}
                      >
                        {tpl.lawTag}
                      </span>
                    </div>
                    <div
                      className={`text-xs font-bold transition-colors line-clamp-1 ${
                        isDarkMode ? 'text-slate-100 group-hover:text-blue-400' : 'text-slate-900 group-hover:text-blue-700'
                      }`}
                    >
                      {tpl.name}
                    </div>
                    <div
                      className={`text-xs line-clamp-2 mt-0.5 leading-snug ${
                        isDarkMode ? 'text-slate-400' : 'text-slate-600'
                      }`}
                    >
                      {tpl.desc}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="pt-2">
              <Button
                onClick={handleStartReview}
                disabled={isLoading || !content.trim()}
                variant="default"
                className="w-full py-3.5 bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white font-bold text-sm rounded-xl shadow-sm disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
              >
                {isLoading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin text-white" />
                    <span>Đang phân tích &amp; đối chiếu điều luật...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-white" />
                    <span>Bắt đầu rà soát rủi ro pháp lý</span>
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>

        {/* Right Column: Review Results Dashboard (7 Cols) */}
        <div className="lg:col-span-7">
          {!reviewResult && !isLoading && (
            <div className={`p-12 sm:p-16 text-center rounded-3xl border shadow-sm space-y-5 ${
              isDarkMode ? 'bg-[#100e2f] border-[#272967]' : 'bg-white border-slate-200'
            }`}>
              <div className="w-16 h-16 rounded-2xl bg-amber-100 text-[#b25e00] border border-amber-200 flex items-center justify-center mx-auto shadow-inner">
                <ShieldCheck className="w-8 h-8" />
              </div>
              <div className="max-w-md mx-auto space-y-2">
                <h3 className={`text-xl font-bold ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>
                  Sẵn sàng rà soát hợp đồng &amp; bài tập
                </h3>
                <p className={`text-xs sm:text-sm leading-relaxed ${isDarkMode ? 'text-slate-400' : 'text-slate-600'}`}>
                  Nhập văn bản hoặc chọn một trong các mẫu tình huống bên trái, sau đó nhấn <strong className={isDarkMode ? 'text-white' : 'text-slate-900'}>"Bắt đầu rà soát"</strong> để nhận báo cáo đối chiếu chi tiết theo quy định pháp luật.
                </p>
              </div>
            </div>
          )}

          {isLoading && (
            <div className={`p-16 text-center rounded-3xl border shadow-sm space-y-4 ${
              isDarkMode ? 'bg-[#100e2f] border-[#272967]' : 'bg-white border-slate-200'
            }`}>
              <div className="w-12 h-12 rounded-full border-4 border-blue-600 border-t-transparent animate-spin mx-auto" />
              <div className="space-y-1.5">
                <h4 className={`text-base font-bold ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>
                  Đang quét rà soát điều khoản...
                </h4>
                <p className={`text-xs ${isDarkMode ? 'text-slate-400' : 'text-slate-600'}`}>
                  Đối chiếu 38 lĩnh vực pháp luật, Bộ luật Dân sự, Lao động, Hình sự và Barem chuẩn
                </p>
              </div>
            </div>
          )}

          {reviewResult && (
            <div className="space-y-6 animate-fade-in no-print">
              {/* Score & Summary Card */}
              <div className={`p-6 sm:p-8 rounded-3xl border shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-6 ${
                isDarkMode ? 'bg-[#100e2f] border-[#272967]' : 'bg-white border-slate-200'
              }`}>
                <div className="flex items-center gap-5">
                  {/* Score badge */}
                  <div
                    className={`w-20 h-20 rounded-2xl flex flex-col items-center justify-center font-black shadow-md ${
                      reviewResult.score >= 80
                        ? 'bg-emerald-50 text-emerald-700 border-2 border-emerald-300'
                        : reviewResult.score >= 60
                        ? 'bg-amber-50 text-amber-700 border-2 border-amber-300'
                        : 'bg-rose-50 text-rose-700 border-2 border-rose-300'
                    }`}
                  >
                    <span className="text-3xl font-black">{reviewResult.score}</span>
                    <span className="text-xs tracking-wider uppercase font-bold">/100 Điểm</span>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-sm font-bold ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>
                        Điểm an toàn pháp lý:
                      </span>
                      <span
                        className={`text-xs font-bold px-2.5 py-0.5 rounded-full uppercase ${
                          reviewResult.riskLevel === 'low'
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                            : reviewResult.riskLevel === 'medium'
                            ? 'bg-amber-100 text-amber-800 border border-amber-200'
                            : 'bg-rose-100 text-rose-800 border border-rose-200'
                        }`}
                      >
                        {reviewResult.riskLevel === 'low'
                          ? 'Mức rủi ro: Thấp'
                          : reviewResult.riskLevel === 'medium'
                          ? 'Mức rủi ro: Trung bình'
                          : 'Mức rủi ro: Cao (Nguy cơ vô hiệu)'}
                      </span>
                    </div>
                    <p className={`text-xs ${isDarkMode ? 'text-slate-300' : 'text-slate-600'}`}>
                      Phát hiện <strong className={isDarkMode ? 'text-white' : 'text-slate-900'}>{reviewResult.totalIssues}</strong> vấn đề cần lưu ý hoặc khắc phục trong văn bản.
                    </p>
                  </div>
                </div>

                {/* Report Action buttons */}
                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopyReport}
                    className={`p-2.5 px-3.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                      isDarkMode 
                        ? 'border-[#272967] hover:bg-white/10 text-slate-200' 
                        : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                    title="Sao chép toàn bộ báo cáo"
                  >
                    {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                    <span>{copied ? 'Đã sao chép' : 'Sao chép'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => window.print()}
                    className={`p-2.5 px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                      isDarkMode 
                        ? 'bg-white/15 hover:bg-white/20 text-white' 
                        : 'bg-slate-900 hover:bg-slate-800 text-white shadow-xs'
                    }`}
                  >
                    <Printer className="w-4 h-4" />
                    <span>In / PDF</span>
                  </button>
                </div>
              </div>

              {/* Issues List */}
              <div className="space-y-4">
                <h3 className={`text-base font-bold flex items-center gap-2 ${
                  isDarkMode ? 'text-white' : 'text-slate-900'
                }`}>
                  <AlertTriangle className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                  <span>Danh sách vấn đề &amp; Kiến nghị sửa đổi ({reviewResult.issues.length})</span>
                </h3>

                {reviewResult.issues.map((issue: any, idx: number) => (
                  <div
                    key={idx}
                    className={`p-6 rounded-3xl border shadow-sm space-y-4 transition-all ${
                      isDarkMode ? 'bg-[#100e2f]' : 'bg-white'
                    } ${
                      issue.severity === 'critical'
                        ? 'border-rose-200 ring-1 ring-rose-100'
                        : issue.severity === 'warning'
                        ? 'border-amber-200'
                        : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className={`text-xs font-bold flex items-center gap-2 ${
                        isDarkMode ? 'text-white' : 'text-slate-800'
                      }`}>
                        <span
                          className={`w-2.5 h-2.5 rounded-full ${
                            issue.severity === 'critical'
                              ? 'bg-rose-500'
                              : issue.severity === 'warning'
                              ? 'bg-blue-600'
                              : 'bg-sky-500'
                          }`}
                        />
                        {issue.category}
                      </span>
                      <span
                        className={`text-xs uppercase font-bold px-2.5 py-0.5 rounded-md ${
                          issue.severity === 'critical'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : issue.severity === 'warning'
                            ? 'bg-amber-50 text-[#b25e00] border border-amber-200'
                            : 'bg-sky-50 text-sky-700 border border-sky-200'
                        }`}
                      >
                        {issue.severity === 'critical'
                          ? 'Nghiêm trọng (Vô hiệu)'
                          : issue.severity === 'warning'
                          ? 'Cảnh báo rủi ro'
                          : 'Gợi ý barem'}
                      </span>
                    </div>

                    {/* Excerpt */}
                    <div className={`p-3.5 rounded-xl border text-xs font-mono italic ${
                      isDarkMode ? 'bg-[#181818] border-[#272967] text-slate-200' : 'bg-slate-50 border-slate-200 text-slate-800'
                    }`}>
                      "{issue.clauseText}"
                    </div>

                    {/* Analysis Description */}
                    <p className={`text-xs sm:text-sm leading-relaxed ${
                      isDarkMode ? 'text-slate-300' : 'text-slate-600'
                    }`}>
                      {issue.description}
                    </p>

                    {/* Legal Basis */}
                    <div className="flex items-center gap-2 text-xs flex-wrap">
                      <span className={`font-bold ${isDarkMode ? 'text-slate-400' : 'text-slate-600'}`}>
                        Căn cứ pháp lý:
                      </span>
                      <span className="px-2.5 py-0.5 rounded-md bg-amber-100 text-[#b25e00] font-bold border border-amber-200">
                        {issue.legalBasis}
                      </span>
                    </div>

                    {/* Recommendation */}
                    <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-1.5">
                      <div className="font-bold flex items-center gap-1.5 text-emerald-800">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        <span>Kiến nghị giải pháp điều chỉnh:</span>
                      </div>
                      <p className="leading-relaxed">{issue.recommendation}</p>
                    </div>

                    {/* Ask AI about this issue */}
                    <div className="pt-1 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          onAskAi(`Giải thích chi tiết về quy định: ${issue.legalBasis} và cách viết lại điều khoản này?`)
                        }
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-[#c67100] hover:text-[#995700] hover:underline transition-colors cursor-pointer"
                      >
                        <span>Hỏi sâu hơn về quy định</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Valid Points */}
              {reviewResult.validPoints && reviewResult.validPoints.length > 0 && (
                <div className={`p-6 rounded-3xl border shadow-sm space-y-3 ${
                  isDarkMode ? 'bg-[#100e2f] border-[#272967]' : 'bg-white border-slate-200'
                }`}>
                  <h4 className={`text-xs font-bold flex items-center gap-2 ${
                    isDarkMode ? 'text-white' : 'text-slate-800'
                  }`}>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Các điểm hợp lệ ghi nhận:</span>
                  </h4>
                  <ul className={`space-y-2 text-xs ${isDarkMode ? 'text-slate-300' : 'text-slate-600'}`}>
                    {reviewResult.validPoints.map((point: string, idx: number) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="text-emerald-500 font-bold">•</span>
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
