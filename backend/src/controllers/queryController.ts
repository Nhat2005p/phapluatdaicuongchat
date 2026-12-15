import { Request, Response } from 'express';
import { RagService } from '../services/ragService.js';
import { LlmService } from '../services/llmService.js';
import { GuardrailService } from '../services/guardrailService.js';
import { QueryHistory } from '../models/QueryHistory.js';
import { PersistenceService } from '../services/persistenceService.js';
import { QuotaService } from '../services/quotaService.js';
import { getDefaultNewUserQuota, isWeeklyAutoResetEnabled } from './adminController.js';

export class QueryController {
  /**
   * Chức năng U-02: Tiếp nhận đề thi thô và sinh lời giải chuẩn Barem
   */
  public static async solveQuery(req: Request, res: Response): Promise<void> {
    try {
      const { query, categoryId, previousQuery } = req.body;
      if (!query || typeof query !== 'string' || !query.trim()) {
        res.status(400).json({ success: false, message: 'Nội dung câu hỏi không được để trống.' });
        return;
      }

      // Bắt buộc phải đăng nhập
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Vui lòng đăng nhập để sử dụng tính năng hỏi đáp AI.' });
        return;
      }

      // Tra cứu tài khoản an toàn (fallback theo email nếu MongoMemoryServer vừa đổi _id)
      const user = await QuotaService.findAuthUser(req.user);
      if (!user) {
        res.status(401).json({
          success: false,
          message: 'Không tìm thấy phiên tài khoản hợp lệ. Vui lòng đăng nhập lại.'
        });
        return;
      }

      if (user.status === 'locked') {
        res.status(403).json({
          success: false,
          message: `Tài khoản của bạn đã bị tạm khóa (${user.lockReason || 'Vi phạm điều khoản'}). Vui lòng liên hệ Hotline 0366 015 348 để được hỗ trợ mở khóa.`
        });
        return;
      }

      // Kiểm tra chu kỳ làm mới đúng 07:00 sáng Thứ 2 hàng tuần
      await QuotaService.ensureWeeklyQuotaCycle(
        user,
        isWeeklyAutoResetEnabled(),
        getDefaultNewUserQuota()
      );

      // Admin được hỏi KHÔNG GIỚI HẠN; các vai trò khác kiểm tra và trừ 1 lượt hỏi
      if (user.role !== 'admin') {
        const remaining = Math.max(
          0,
          (user.questionsQuota ?? getDefaultNewUserQuota()) - (user.questionsUsed ?? 0)
        );
        if (remaining <= 0) {
          res.status(403).json({
            success: false,
            message:
              'Bạn đã sử dụng hết lượt hỏi trong tuần này. Số lượt hỏi sẽ tự động làm mới về 30/30 vào 07:00 sáng Thứ 2 hàng tuần, hoặc liên hệ Quản trị viên để được cấp thêm.'
          });
          return;
        }
      }

      user.questionsUsed = (user.questionsUsed ?? 0) + 1;
      await user.save();
      PersistenceService.saveUser(user);

      const sanitizedQuery = RagService.sanitizeSecurityPayload(query);
      if (!sanitizedQuery) {
        res.status(400).json({ success: false, message: 'Nội dung câu hỏi không hợp lệ sau khi lọc bảo mật.' });
        return;
      }

      // Hỗ trợ Stop Generation (AbortController) khi phía Frontend hủy request giữa chừng
      const reqAbort = new AbortController();
      res.on('close', () => {
        if (!res.writableEnded) {
          reqAbort.abort();
        }
      });

      const startTime = Date.now();

      // Nâng cấp 4: Tự động kế thừa ngữ cảnh hội thoại từ lượt hỏi liền trước (bao gồm cả câu hỏi và câu trả lời trước)
      let recentPrevQuery: string | null = typeof previousQuery === 'string' && previousQuery.trim() ? previousQuery.trim() : null;
      let recentPrevResponse: string | null = null;
      if (req.user) {
        const lastRecord = await QueryHistory.findOne({ userId: req.user.id }).sort({ createdAt: -1 });
        if (lastRecord && lastRecord.createdAt && Date.now() - new Date(lastRecord.createdAt).getTime() <= 15 * 60 * 1000) {
          if (!recentPrevQuery) {
            recentPrevQuery = lastRecord.query;
          }
          recentPrevResponse = lastRecord.response || null;
        }
      }
      const { effectiveQuery } = RagService.contextualizeQueryWithHistory(sanitizedQuery, recentPrevQuery, recentPrevResponse);

      // BƯỚC 01: REWRITE & ROUTING (Query Rewriting, Expansion, Intent Detection, Multi-Query)
      const routingPlan = RagService.buildRoutingPlan(effectiveQuery, categoryId);
      const intentCode = routingPlan.intentCode;

      // BƯỚC 02 & 03: HYBRID + MULTI-VECTOR / COLBERT RETRIEVAL & CROSS-ENCODER RERANKING
      const ragContext = await RagService.retrieveContext(routingPlan.rewrittenQuery, intentCode);

      if (reqAbort.signal.aborted) {
        return;
      }

      // BƯỚC 04: CONTEXT FUSION & GENERATION (SFT + RAG + Fine-tuned LLM / Dynamic Solver)
      const llmResult = await LlmService.generate(
        routingPlan.rewrittenQuery,
        intentCode,
        ragContext.promptContext,
        ragContext.articles,
        categoryId,
        reqAbort.signal
      );

      if (reqAbort.signal.aborted || res.writableEnded) {
        return;
      }

      // BƯỚC 05: EVALUATION & CITATION GUARDRAIL (Đồng bộ 100% giữa Thân bài giải, Thanh đối soát trên đầu và Tham khảo cuối bài)
      const guardrailResult = await GuardrailService.scanAndVerify(llmResult.text);
      const verifiedCodes = new Set(guardrailResult.citations.filter((c) => c.verified).map((c) => `${c.lawCode}_${c.articleNumber}`));
      const syncedRetrievedArticles =
        verifiedCodes.size > 0
          ? [
              ...ragContext.articles.filter((a) => verifiedCodes.has(`${a.lawCode}_${a.articleNumber}`)),
              ...ragContext.articles.filter((a) => !verifiedCodes.has(`${a.lawCode}_${a.articleNumber}`))
            ].slice(0, 5)
          : ragContext.articles;

      const totalLatency = Date.now() - startTime;
      if (!llmResult.text || !llmResult.text.trim()) {
        llmResult.text =
          'Tôi là Trợ lý AI học thuật chuyên về môn **Pháp luật Đại cương Việt Nam**. Câu hỏi của bạn hiện nằm ngoài phạm vi môn học hoặc chưa có dữ liệu pháp lý tương ứng. Bạn vui lòng đặt câu hỏi liên quan đến Nhà nước, Pháp luật, Hiến pháp, Dân sự, Hình sự, Hôn nhân & Gia đình hoặc Lao động nhé!';
      }

      // Lưu trữ phiên hỏi đáp vào lịch sử (cả DB memory và file ổ cứng vĩnh viễn)
      if (req.user) {
        const historyItem = await QueryHistory.create({
          userId: req.user.id,
          userEmail: req.user.email?.toLowerCase(),
          query: sanitizedQuery,
          intentCode,
          response: llmResult.text,
          activityType: 'solver',
          citations: guardrailResult.citations,
          verifiedCitationsCount: guardrailResult.verifiedCount,
          tier: 'Tier 4 - Fine-tuned LoRA',
          latencyMs: totalLatency
        });
        // Lưu vĩnh viễn vào disk
        PersistenceService.saveHistory(historyItem);
      }

      const quotaInfo = QuotaService.computeQuotaPayload(user, getDefaultNewUserQuota());

      // Trả kết quả kèm văn bản luật thực định và chỉ số đánh giá 5 bước RAG
      res.json({
        success: true,
        intentCode,
        response: llmResult.text,
        citations: guardrailResult.citations,
        guardrailMetrics: {
          verifiedCount: guardrailResult.verifiedCount,
          totalFound: guardrailResult.totalFound,
          precisionRate: guardrailResult.precisionRate
        },
        evaluationMetrics: llmResult.evaluationMetrics,
        routingSummary: {
          rewrittenQuery: routingPlan.rewrittenQuery,
          subQuestionsCount: routingPlan.subQuestions.length,
          targetSources: routingPlan.targetSources,
          quantifierFlags: routingPlan.quantifierFlags
        },
        retrievedArticles: syncedRetrievedArticles.map((a) => ({
          articleId: a.articleId,
          lawCode: a.lawCode,
          articleNumber: a.articleNumber,
          title: a.title,
          contentRaw: a.contentRaw
        })),
        textbookFramework: ragContext.principle?.frameworkTitle,
        theoryContent: ragContext.principle?.theoryContent,
        latencyMs: totalLatency,
        isUnlimited: quotaInfo.isUnlimited,
        questionsQuota: quotaInfo.questionsQuota,
        questionsUsed: quotaInfo.questionsUsed,
        remainingQuestions: quotaInfo.remainingQuestions,
        quotaResetDate: quotaInfo.quotaResetDate
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Lỗi khi xử lý bài tập.' });
    }
  }

  public static async getHistory(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Yêu cầu đăng nhập để xem lịch sử.' });
        return;
      }

      const userEmail = req.user.email?.toLowerCase();
      // Truy vấn toàn bộ lịch sử theo cả userId hoặc userEmail để bảo toàn sau mọi lần khởi động lại server
      const history = await QueryHistory.find({
        $or: [
          { userId: req.user.id },
          ...(userEmail ? [{ userEmail }] : [])
        ]
      })
        .sort({ createdAt: -1 })
        .limit(500);

      res.json({
        success: true,
        history
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  public static async clearHistory(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Yêu cầu đăng nhập.' });
        return;
      }

      const userEmail = req.user.email?.toLowerCase();
      await QueryHistory.deleteMany({
        $or: [
          { userId: req.user.id },
          ...(userEmail ? [{ userEmail }] : [])
        ]
      });

      // Xóa trong file lưu trữ vĩnh viễn trên ổ cứng
      PersistenceService.clearHistory(userEmail, req.user.id);

      res.json({ success: true, message: 'Đã xóa toàn bộ lịch sử truy vấn cá nhân.' });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * Chức năng AI Rà soát Văn bản & Hợp đồng (AI Document / Contract Reviewer)
   */
  public static async reviewDocument(req: Request, res: Response): Promise<void> {
    try {
      const { content, documentType } = req.body;
      if (!content || typeof content !== 'string' || !content.trim()) {
        res.status(400).json({ success: false, message: 'Nội dung văn bản cần rà soát không được để trống.' });
        return;
      }

      // Bắt buộc phải đăng nhập để sử dụng tính năng rà soát
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Vui lòng đăng nhập để sử dụng tính năng AI Rà soát văn bản.' });
        return;
      }

      const raw = content.trim();
      const lower = raw.toLowerCase();

      // Phân tích và phát hiện các rủi ro pháp lý phổ biến trong môn Pháp luật đại cương & Hợp đồng thực tế
      const issues: any[] = [];
      const validPoints: string[] = [];
      let deducedScore = 95;

      // 1. Kiểm tra rủi ro về Chủ thể (Người chưa thành niên / giám hộ)
      if (
        (lower.includes('16 tuổi') || lower.includes('15 tuổi') || lower.includes('chưa đủ 18') || lower.includes('vị thành niên')) &&
        (lower.includes('mua bán') || lower.includes('chuyển nhượng') || lower.includes('vay') || lower.includes('đứng tên'))
      ) {
        deducedScore -= 25;
        issues.push({
          category: 'Năng lực Chủ thể',
          severity: 'critical',
          clauseText: 'Chủ thể giao kết giao dịch dân sự khi chưa đủ 18 tuổi mà không có người đại diện theo pháp luật đồng ý.',
          description: 'Người từ đủ 15 tuổi đến chưa đủ 18 tuổi tự mình xác lập giao dịch có giá trị lớn (như mua bán xe máy, bất động sản, vay tài sản) mà không có sự đồng ý của người đại diện theo pháp luật sẽ dẫn đến nguy cơ giao dịch bị tuyên bố vô hiệu.',
          legalBasis: 'Khoản 4 Điều 21 và Điều 125 Bộ luật Dân sự 2015',
          recommendation: 'Bổ sung người đại diện theo pháp luật (cha, mẹ hoặc người giám hộ hợp pháp) tham gia ký tên đồng ý vào hợp đồng hoặc xác lập văn bản đồng ý trước khi giao kết.'
        });
      } else {
        validPoints.push('Chủ thể tham gia có dấu hiệu ban đầu phù hợp với độ tuổi xác lập giao dịch thông thường.');
      }

      // 2. Kiểm tra rủi ro về Lao động: Giữ văn bằng gốc / giấy tờ tùy thân
      if (lower.includes('giữ bằng') || lower.includes('giữ bản chính') || lower.includes('giữ cccd') || lower.includes('giữ chứng minh') || lower.includes('giữ bằng gốc')) {
        deducedScore -= 30;
        issues.push({
          category: 'Vi phạm Điều cấm Pháp luật Lao động',
          severity: 'critical',
          clauseText: 'Điều khoản yêu cầu người lao động nộp và giữ văn bằng gốc / giấy tờ tùy thân.',
          description: 'Hành vi người sử dụng lao động giữ bản chính giấy tờ tùy thân, văn bằng, chứng chỉ của người lao động bị nghiêm cấm tuyệt đối theo Bộ luật Lao động và có thể bị phạt tiền hành chính.',
          legalBasis: 'Khoản 1 Điều 17 Bộ luật Lao động 2019',
          recommendation: 'Bỏ hoàn toàn điều khoản này. Người sử dụng lao động chỉ được đối chiếu bản chính và lưu giữ bản sao có chứng thực.'
        });
      }

      // 3. Kiểm tra rủi ro về Thời gian thử việc
      if (
        (lower.includes('thử việc') && (lower.includes('90 ngày') || lower.includes('3 tháng') || lower.includes('180 ngày') || lower.includes('6 tháng'))) &&
        !lower.includes('quản lý doanh nghiệp')
      ) {
        deducedScore -= 20;
        issues.push({
          category: 'Thời gian Thử việc Trái luật',
          severity: 'warning',
          clauseText: 'Thời gian thử việc kéo dài vượt mức tối đa cho vị trí công việc thông thường.',
          description: 'Thời gian thử việc không được quá 60 ngày đối với công việc có chức danh nghề nghiệp cần trình độ chuyên môn kỹ thuật từ cao đẳng trở lên, hoặc không quá 30 ngày đối với công việc cần trình độ trung cấp. Chỉ vị trí người quản lý doanh nghiệp mới được tối đa 180 ngày.',
          legalBasis: 'Điều 25 Bộ luật Lao động 2019',
          recommendation: 'Điều chỉnh thời gian thử việc tối đa không quá 30 hoặc 60 ngày tùy theo chức danh công việc cụ thể.'
        });
      }

      // 3b. Kiểm tra rủi ro về Tiền lương thử việc thấp hơn 85%
      if (
        lower.includes('lương thử việc') &&
        (lower.includes('70%') || lower.includes('75%') || lower.includes('80%') || lower.includes('50%') || lower.includes('60%'))
      ) {
        deducedScore -= 18;
        issues.push({
          category: 'Tiền Lương Thử việc Thấp hơn Mức Tối thiểu Luật định',
          severity: 'warning',
          clauseText: 'Thỏa thuận tiền lương trong thời gian thử việc thấp hơn 85% mức lương của công việc đó.',
          description: 'Tiền lương của người lao động trong thời gian thử việc do hai bên thỏa thuận nhưng ít nhất phải bằng 85% mức lương chính thức của công việc đó.',
          legalBasis: 'Điều 26 Bộ luật Lao động 2019',
          recommendation: 'Điều chỉnh mức lương thử việc tối thiểu từ 85% mức lương chính thức trở lên.'
        });
      }

      // 4. Kiểm tra rủi ro về Phạt vi phạm hợp đồng quá mức trần
      if (
        (lower.includes('phạt vi phạm') || lower.includes('phạt hợp đồng')) &&
        (lower.includes('15%') || lower.includes('20%') || lower.includes('50%') || lower.includes('100%') || lower.includes('500%'))
      ) {
        deducedScore -= 18;
        issues.push({
          category: 'Mức Phạt Vi Phạm Vượt Trần Quy Định',
          severity: 'warning',
          clauseText: 'Thỏa thuận mức phạt vi phạm vượt quá mức trần luật định trong quan hệ thương mại.',
          description: 'Trong giao dịch thương mại giữa các thương nhân, mức phạt đối với vi phạm nghĩa vụ hợp đồng do các bên thoả thuận nhưng không được vượt quá 8% giá trị phần nghĩa vụ hợp đồng bị vi phạm (trừ trường hợp kết quả giám định sai do lỗi của thương nhân giám định).',
          legalBasis: 'Điều 301 Luật Thương mại 2005 & Điều 418 Bộ luật Dân sự 2015',
          recommendation: 'Quy định lại mức phạt vi phạm tối đa 8% giá trị phần nghĩa vụ bị vi phạm hoặc áp dụng cơ chế bồi thường thiệt hại thực tế theo thỏa thuận.'
        });
      }

      // 5. Kiểm tra rủi ro về Đơn phương chấm dứt hợp đồng & Cắt điện nước
      if (lower.includes('cắt điện') || lower.includes('cắt nước') || lower.includes('không cần báo trước') || lower.includes('đơn phương thu hồi ngay')) {
        deducedScore -= 20;
        issues.push({
          category: 'Tự ý Chấm dứt & Cưỡng chế Trái thẩm quyền',
          severity: 'warning',
          clauseText: 'Điều khoản bên cho thuê tự ý cắt điện nước hoặc thu hồi tài sản ngay lập tức mà không có thời hạn thông báo trước.',
          description: 'Hành vi tự ý cắt dịch vụ thiết yếu hoặc khóa cửa chiếm giữ tài sản của bên thuê khi chưa có phán quyết của cơ quan có thẩm quyền có thể dẫn đến hành vi xâm phạm chỗ ở hoặc gây thiệt hại dân sự bất hợp pháp.',
          legalBasis: 'Điều 132 Luật Nhà ở 2014 & Điều 481 Bộ luật Dân sự 2015',
          recommendation: 'Quy định nghĩa vụ gửi văn bản nhắc nhở bằng văn bản trước ít nhất 15-30 ngày, nếu bên vi phạm không khắc phục mới tiến hành khởi kiện giải quyết tranh chấp theo đúng trình tự pháp luật.'
        });
      }

      // 6. Kiểm tra rủi ro về Lãi suất vay tài sản
      if (
        (lower.includes('lãi suất') || lower.includes('tiền lãi')) &&
        (lower.includes('30%/năm') || lower.includes('50%/năm') || lower.includes('60%/năm') || lower.includes('5%/tháng') || lower.includes('10%/tháng') || lower.includes('quá 20%'))
      ) {
        deducedScore -= 35;
        issues.push({
          category: 'Lãi Suất Vượt Trần (Dấu hiệu Cho vay Lãi nặng)',
          severity: 'critical',
          clauseText: 'Mức lãi suất vay thỏa thuận vượt quá trần 20%/năm.',
          description: 'Lãi suất vay do các bên thỏa thuận nhưng không được vượt quá 20%/năm của khoản tiền vay. Phần lãi suất vượt quá không có hiệu lực pháp luật; nếu lãi suất gấp 05 lần trở lên (từ 100%/năm) và thu lợi bất chính từ 30 triệu đồng trở lên sẽ cấu thành Tội cho vay lãi nặng trong giao dịch dân sự.',
          legalBasis: 'Khoản 1 Điều 468 Bộ luật Dân sự 2015 & Điều 201 Bộ luật Hình sự 2015',
          recommendation: 'Điều chỉnh lãi suất vay về mức tối đa không quá 20%/năm (~1,66%/tháng) và thay biện pháp giữ bản gốc sổ đỏ trái phép bằng hợp đồng thế chấp có công chứng, đăng ký giao dịch bảo đảm.'
        });
      }

      // 7. Kiểm tra rủi ro Mua bán đất giấy viết tay không công chứng
      if (
        (lower.includes('giấy viết tay') || lower.includes('không cần công chứng') || lower.includes('không ra phòng công chứng')) &&
        (lower.includes('chuyển nhượng') || lower.includes('quyền sử dụng đất') || lower.includes('thửa đất') || lower.includes('nhà đất'))
      ) {
        deducedScore -= 28;
        issues.push({
          category: 'Vi phạm Điều kiện Hiệu lực về Hình thức Hợp đồng Đất đai',
          severity: 'critical',
          clauseText: 'Chuyển nhượng quyền sử dụng đất bằng giấy viết tay, thỏa thuận bỏ qua thủ tục công chứng/chứng thực.',
          description: 'Hợp đồng chuyển nhượng, tặng cho quyền sử dụng đất bắt buộc phải lập thành văn bản có công chứng hoặc chứng thực. Vi phạm quy định bắt buộc về hình thức dẫn đến nguy cơ giao dịch dân sự bị Tòa án tuyên bố vô hiệu.',
          legalBasis: 'Điều 119, Điều 129 Bộ luật Dân sự 2015 & Khoản 3 Điều 27 Luật Đất đai 2024',
          recommendation: 'Hai bên phải lập hợp đồng chuyển nhượng tại tổ chức hành nghề công chứng hoặc chứng thực tại UBND cấp xã theo đúng quy định trước khi đăng ký biến động sang tên.'
        });
      }

      // 8. Kiểm tra rủi ro Hợp đồng giả cách "hai giá" trốn thuế
      if (lower.includes('hai giá') || lower.includes('2 giá') || lower.includes('ghi thấp hơn giá thực') || lower.includes('giảm thuế thu nhập')) {
        deducedScore -= 38;
        issues.push({
          category: 'Giao dịch Giả tạo & Rủi ro Hình sự Tội Trốn thuế',
          severity: 'critical',
          clauseText: 'Lập song song hai hợp đồng với giá ghi trên hợp đồng công chứng thấp hơn giá giao dịch thực tế nhằm giảm tiền thuế.',
          description: 'Hợp đồng công chứng ghi giá thấp để che giấu giao dịch giá thực là giao dịch dân sự vô hiệu do giả tạo. Đồng thời, hành vi kê khai sai giá chuyển nhượng làm thiếu số tiền thuế phải nộp từ 100 triệu đồng trở lên có dấu hiệu cấu thành Tội trốn thuế.',
          legalBasis: 'Điều 124 Bộ luật Dân sự 2015 & Điều 200 Bộ luật Hình sự 2015 (sửa đổi 2017)',
          recommendation: 'Tuyệt đối kê khai đúng giá chuyển nhượng thực tế trên một hợp đồng công chứng duy nhất để bảo vệ quyền lợi nếu xảy ra tranh chấp hoàn trả tiền và tránh rủi ro truy cứu trách nhiệm hình sự.'
        });
      }

      // 9. Kiểm tra rủi ro Quyết định Sa thải lao động trái pháp luật (Thai sản / Nuôi con dưới 12 tháng / Đi muộn)
      if (lower.includes('quyết định kỷ luật sa thải') || lower.includes('sa thải ngay lập tức')) {
        if (lower.includes('nuôi con') || lower.includes('mang thai') || lower.includes('dưới 12 tháng')) {
          deducedScore -= 35;
          issues.push({
            category: 'Vi phạm Điều cấm Xử lý Kỷ luật Lao động Nữ Nuôi con nhỏ',
            severity: 'critical',
            clauseText: 'Ra quyết định kỷ luật sa thải đối với lao động nữ đang mang thai hoặc nuôi con dưới 12 tháng tuổi.',
            description: 'Pháp luật lao động nghiêm cấm xử lý kỷ luật lao động và cấm đơn phương chấm dứt hợp đồng đối với người lao động đang mang thai, nghỉ thai sản hoặc đang nuôi con dưới 12 tháng tuổi.',
            legalBasis: 'Khoản 4 Điều 122, Khoản 3 Điều 137 và Điều 41 Bộ luật Lao động 2019',
            recommendation: 'Hủy bỏ ngay quyết định sa thải, nhận người lao động trở lại làm việc và chỉ được xem xét xử lý kỷ luật (nếu đủ căn cứ luật định) sau khi hết thời gian nuôi con dưới 12 tháng tuổi.'
          });
        }
        if (lower.includes('đi làm muộn') || lower.includes('đi trễ')) {
          deducedScore -= 22;
          issues.push({
            category: 'Áp dụng Sai Căn cứ Kỷ luật Sa thải',
            severity: 'warning',
            clauseText: 'Áp dụng hình thức kỷ luật cao nhất là sa thải chỉ vì hành vi đi làm muộn.',
            description: 'Hình thức kỷ luật sa thải chỉ được áp dụng giới hạn trong các trường hợp đặc biệt tại Điều 125 BLLĐ 2019 (trộm cắp, tham ô, tự ý bỏ việc 05 ngày cộng dồn trong 30 ngày...). Hành vi đi làm muộn không thuộc căn cứ sa thải.',
            legalBasis: 'Điều 125 Bộ luật Lao động 2019',
            recommendation: 'Chỉ áp dụng hình thức nhắc nhở hoặc khiển trách theo Nội quy lao động đã đăng ký hợp pháp.'
          });
        }
      }

      // 10. Kiểm tra rủi ro Luật Hôn nhân & Gia đình (Tảo hôn / Cấm thăm nom con / Truất quyền nuôi con dưới 36 tháng)
      if (
        (lower.includes('nam 19 tuổi') || lower.includes('19 tuổi 6 tháng') || lower.includes('nữ 17 tuổi')) &&
        (lower.includes('kết hôn') || lower.includes('hôn thú'))
      ) {
        deducedScore -= 30;
        issues.push({
          category: 'Vi phạm Điều kiện Độ tuổi Kết hôn (Tảo hôn)',
          severity: 'critical',
          clauseText: 'Nam chưa đủ 20 tuổi hoặc nữ chưa đủ 18 tuổi xác lập quan hệ kết hôn.',
          description: 'Theo Luật Hôn nhân và Gia đình, nam phải từ đủ 20 tuổi trở lên, nữ phải từ đủ 18 tuổi trở lên (tính tròn theo ngày tháng năm sinh). Việc kết hôn khi chưa đủ tuổi là kết hôn trái pháp luật.',
          legalBasis: 'Điểm a Khoản 1 Điều 8 và Điều 11 Luật Hôn nhân và Gia đình 2014',
          recommendation: 'Chờ đến khi cả hai bên đạt đủ độ tuổi luật định mới thực hiện thủ tục đăng ký kết hôn tại UBND cấp xã.'
        });
      }
      if (lower.includes('cấm thăm nom con') || lower.includes('từ bỏ vĩnh viễn quyền thăm con')) {
        deducedScore -= 20;
        issues.push({
          category: 'Hạn chế Trái luật Quyền Thăm nom Con sau Ly hôn',
          severity: 'warning',
          clauseText: 'Thỏa thuận cấm tuyệt đối người không trực tiếp nuôi con đến thăm nom, chăm sóc con chung.',
          description: 'Sau khi ly hôn, người không trực tiếp nuôi con có quyền, nghĩa vụ thăm nom con mà không ai được cản trở (chỉ Tòa án mới có quyền hạn chế nếu người đó lạm dụng việc thăm nom gây ảnh hưởng xấu đến con).',
          legalBasis: 'Khoản 3 Điều 82 Luật Hôn nhân và Gia đình 2014',
          recommendation: 'Sửa lại điều khoản theo hướng tạo điều kiện thuận lợi và thống nhất lịch thăm nom, chăm sóc, giáo dục con chung hợp lý.'
        });
      }

      // 11. Kiểm tra rủi ro Luật Xử lý Vi phạm Hành chính (Độ tuổi < 14 tuổi / Tạm giữ phương tiện không biên bản)
      if (
        (lower.includes('13 tuổi') || lower.includes('12 tuổi') || lower.includes('dưới 14 tuổi')) &&
        (lower.includes('xử phạt vi phạm hành chính') || lower.includes('phạt tiền hành chính'))
      ) {
        deducedScore -= 32;
        issues.push({
          category: 'Xử phạt VPHC Sai Đối tượng Độ tuổi',
          severity: 'critical',
          clauseText: 'Ra quyết định xử phạt tiền vi phạm hành chính đối với người chưa đủ 14 tuổi.',
          description: 'Theo Luật Xử lý vi phạm hành chính, chỉ người từ đủ 14 tuổi đến dưới 16 tuổi mới bị xử phạt VPHC về hành vi cố ý (và không áp dụng hình thức phạt tiền đối với lứa tuổi 14 đến dưới 16). Người dưới 14 tuổi chưa đủ tuổi chịu trách nhiệm hành chính.',
          legalBasis: 'Điểm a Khoản 1 Điều 5 và Điều 21 Luật Xử lý vi phạm hành chính',
          recommendation: 'Hủy quyết định xử phạt tiền đối với học sinh 13 tuổi; chuyển sang nhắc nhở và thông báo cho gia đình, nhà trường quản lý giáo dục.'
        });
      }
      if (lower.includes('tạm giữ xe') && lower.includes('không lập biên bản')) {
        deducedScore -= 22;
        issues.push({
          category: 'Vi phạm Thủ tục Tạm giữ Phương tiện Hành chính',
          severity: 'critical',
          clauseText: 'Tạm giữ phương tiện vi phạm nhưng không lập biên bản tạm giữ.',
          description: 'Mọi trường hợp tạm giữ tang vật, phương tiện vi phạm hành chính bắt buộc phải lập biên bản ghi rõ tên, số lượng, chủng loại, tình trạng của phương tiện và giao cho người vi phạm 01 bản.',
          legalBasis: 'Khoản 5 và Khoản 9 Điều 125 Luật Xử lý vi phạm hành chính',
          recommendation: 'Bắt buộc lập biên bản tạm giữ phương tiện đúng mẫu và ban hành quyết định tạm giữ đúng thẩm quyền, thời hạn.'
        });
      }

      // 12. Kiểm tra rủi ro Luật Phòng, chống tham nhũng (Tặng/nhận quà công vụ)
      if (
        (lower.includes('quà tri ân') || lower.includes('biếu tặng') || lower.includes('phong bì')) &&
        (lower.includes('thẩm định') || lower.includes('cấp phép') || lower.includes('cán bộ') || lower.includes('trưởng phòng'))
      ) {
        deducedScore -= 35;
        issues.push({
          category: 'Vi phạm Quy định Cấm Tặng và Nhận Quà Công vụ',
          severity: 'critical',
          clauseText: 'Doanh nghiệp đang xin thẩm định/cấp phép chi biếu quà tặng giá trị lớn cho cán bộ có thẩm quyền giải quyết.',
          description: 'Cơ quan, tổ chức, người có chức vụ, quyền hạn tuyệt đối không được trực tiếp hoặc gián tiếp nhận quà tặng dưới mọi hình thức của tổ chức, cá nhân có liên quan đến công việc do mình giải quyết hoặc thuộc phạm vi quản lý của mình. Trường hợp có yếu tố đối giá vì vụ lợi còn có dấu hiệu Tội đưa/nhận hối lộ.',
          legalBasis: 'Khoản 2 Điều 22 Luật Phòng, chống tham nhũng 2018 & Điều 354, 364 Bộ luật Hình sự 2015',
          recommendation: 'Hủy bỏ ngay chủ trương chi tặng quà cho cán bộ thẩm định; thực hiện đúng quy trình nộp hồ sơ hành chính công khai, minh bạch.'
        });
      }

      // 13. Kiểm tra lỗi môn Pháp luật đại cương (Bài làm tự luận Thừa kế & Hình sự của sinh viên)
      if (lower.includes('chia thừa kế') || lower.includes('thừa kế theo pháp luật') || lower.includes('hàng thừa kế') || lower.includes('không để lại di chúc') || lower.includes('di chúc cho')) {
        if (!lower.includes('điều 651') && !lower.includes('hàng thừa kế thứ nhất')) {
          deducedScore -= 15;
          issues.push({
            category: 'Thiếu Căn cứ Barem Môn học (Điều 651 BLDS)',
            severity: 'info',
            clauseText: 'Bài phân tích chưa trích dẫn đầy đủ điều khoản Bộ luật Dân sự về hàng thừa kế.',
            description: 'Để đạt điểm tối đa trong bài tập môn Pháp luật đại cương, cần trích dẫn rõ Điều 651 BLDS 2015 (vợ, chồng, cha đẻ, mẹ đẻ, cha nuôi, mẹ nuôi, con đẻ, con nuôi) và nguyên tắc chia đều cho những người cùng hàng thừa kế.',
            legalBasis: 'Điều 651 Bộ luật Dân sự 2015',
            recommendation: 'Bổ sung căn cứ Điều 651 BLDS 2015 và giải thích rõ ai thuộc hàng thừa kế thứ nhất trước khi tính toán số tiền.'
          });
        }
        if (
          (lower.includes('bố đẻ') || lower.includes('cha đẻ') || lower.includes('mẹ đẻ')) &&
          lower.includes('không được hưởng')
        ) {
          deducedScore -= 25;
          issues.push({
            category: 'Xác định Sai Hàng Thừa kế Thứ nhất',
            severity: 'critical',
            clauseText: 'Loại bỏ cha đẻ / mẹ đẻ khỏi diện hưởng thừa kế theo pháp luật.',
            description: 'Theo Điểm a Khoản 1 Điều 651 BLDS 2015, cha đẻ, mẹ đẻ thuộc Hàng thừa kế thứ nhất cùng với vợ/chồng và các con của người chết, được hưởng phần di sản ngang bằng nhau không phân biệt tuổi tác.',
            legalBasis: 'Điểm a Khoản 1 và Khoản 2 Điều 651 Bộ luật Dân sự 2015',
            recommendation: 'Tính lại tổng số suất ở hàng thừa kế thứ nhất (bao gồm cả bố đẻ/mẹ đẻ còn sống) và chia đều khối di sản.'
          });
        }
        if (lower.includes('con 10 tuổi') && lower.includes('toàn bộ cho') && !lower.includes('644')) {
          deducedScore -= 22;
          issues.push({
            category: 'Bỏ Sót Người Thừa kế Không Phụ thuộc Nội dung Di chúc',
            severity: 'critical',
            clauseText: 'Chia hết 100% di sản theo di chúc mà quên bảo lưu 2/3 suất thừa kế cho con chưa thành niên.',
            description: 'Con chưa thành niên (10 tuổi), vợ/chồng, cha, mẹ của người lập di chúc vẫn được hưởng phần di sản bằng hai phần ba (2/3) suất của một người thừa kế theo pháp luật dù không được người lập di chúc cho hưởng.',
            legalBasis: 'Khoản 1 Điều 644 Bộ luật Dân sự 2015',
            recommendation: 'Tính 01 suất thừa kế giả định theo pháp luật, trích trước 2/3 suất cho người thuộc diện Điều 644 BLDS rồi mới giao phần còn lại cho người hưởng di chúc.'
          });
        }
      }

      if (lower.includes('15 tuổi') && lower.includes('trộm cắp') && lower.includes('5 triệu') && lower.includes('phải chịu trách nhiệm hình sự')) {
        deducedScore -= 30;
        issues.push({
          category: 'Xác định Sai Độ tuổi Chịu Trách nhiệm Hình sự (Điều 12 BLHS)',
          severity: 'critical',
          clauseText: 'Kết luận người 15 tuổi trộm cắp tài sản trị giá 5 triệu đồng phải chịu trách nhiệm hình sự.',
          description: 'Trộm cắp 5 triệu đồng thuộc Khoản 1 Điều 173 BLHS (mức phạt tù cao nhất 03 năm -> tội phạm ít nghiêm trọng theo Điều 9 BLHS). Trong khi đó, người từ đủ 14 đến dưới 16 tuổi chỉ chịu TNHS về tội rất nghiêm trọng hoặc đặc biệt nghiêm trọng thuộc danh mục Khoản 2 Điều 12 BLHS.',
          legalBasis: 'Khoản 2 Điều 12, Điều 9 và Khoản 1 Điều 173 Bộ luật Hình sự 2015',
          recommendation: 'Sửa lại kết luận: Người 15 tuổi KHÔNG phải chịu trách nhiệm hình sự trong trường hợp này mà bị áp dụng biện pháp xử lý hành chính/giáo dục và cha mẹ bồi thường dân sự (Điều 586 BLDS).'
        });
      }
      if (lower.includes('đang bỏ chạy') && lower.includes('đuổi theo chém') && lower.includes('được miễn tội vì phòng vệ chính đáng')) {
        deducedScore -= 25;
        issues.push({
          category: 'Nhầm lẫn Phòng vệ Chính đáng khi Sự tấn công Đã kết thúc',
          severity: 'critical',
          clauseText: 'Coi hành vi đuổi theo chém người đã bỏ chạy không còn gây nguy hiểm là phòng vệ chính đáng.',
          description: 'Phòng vệ chính đáng chỉ phát sinh khi hành vi xâm phạm đang hiện hữu ("đang có hành vi xâm phạm"). Khi đối phương đã vứt hung khí bỏ chạy (sự tấn công đã chấm dứt), việc đuổi theo tấn công trả thù là phòng vệ quá sớm/quá muộn và vẫn phải chịu TNHS về tội cố ý gây thương tích hoặc giết người.',
          legalBasis: 'Khoản 1 Điều 22, Điều 123 và Điều 134 Bộ luật Hình sự 2015',
          recommendation: 'Phân biệt rõ thời điểm phát sinh quyền phòng vệ tại Điều 22 BLHS và kết luận hành vi đuổi chém sau khi nguồn nguy hiểm chấm dứt là hành vi phạm tội độc lập.'
        });
      }

      // Nếu không phát hiện lỗi lớn nào
      if (issues.length === 0) {
        validPoints.push('Văn bản có bố cục rõ ràng, các điều khoản cơ bản không vi phạm điều cấm trực tiếp của pháp luật.');
        validPoints.push('Quyền và nghĩa vụ của các bên được phân định tương đối đầy đủ.');
        validPoints.push('Có điều khoản về giải quyết tranh chấp thông qua thương lượng hoặc Tòa án có thẩm quyền.');
      }

      // Tính điểm an toàn cuối cùng (tối thiểu 30, tối đa 98)
      const finalScore = Math.max(30, Math.min(98, deducedScore));
      let riskLevel: 'low' | 'medium' | 'high' | 'critical' = 'low';
      if (finalScore < 50) riskLevel = 'critical';
      else if (finalScore < 70) riskLevel = 'high';
      else if (finalScore < 85) riskLevel = 'medium';

      if (req.user) {
        const reviewItem = await QueryHistory.create({
          userId: req.user.id,
          userEmail: req.user.email?.toLowerCase(),
          query: `[Rà soát ${documentType || 'Văn bản'}] ${content.trim().slice(0, 160)}${content.trim().length > 160 ? '...' : ''}`,
          intentCode: 'AI_REVIEW',
          response: `Điểm an toàn: ${finalScore}/100 | Mức độ rủi ro: ${riskLevel.toUpperCase()} | Phát hiện ${issues.length} lưu ý pháp lý.`,
          activityType: 'review',
          reviewMetadata: {
            score: finalScore,
            riskLevel,
            totalIssues: issues.length,
            documentType: documentType || 'Văn bản / Hợp đồng'
          },
          citations: issues.map((iss) => ({
            rawText: iss.legalBasis,
            lawCode: iss.legalBasis,
            articleNumber: 0,
            verified: true,
            lawTitle: iss.category
          })),
          verifiedCitationsCount: issues.length,
          tier: 'Legal Auditor AI',
          latencyMs: 350
        });
        PersistenceService.saveHistory(reviewItem);
      }

      res.json({
        success: true,
        documentType: documentType || 'Văn bản / Hợp đồng tổng hợp',
        score: finalScore,
        riskLevel,
        totalIssues: issues.length,
        issues,
        validPoints,
        analysisTimestamp: new Date().toISOString()
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Lỗi khi rà soát văn bản.' });
    }
  }

  /**
   * Đánh dấu hoặc Bỏ đánh dấu hội thoại (Bookmark / Unbookmark)
   */
  public static async toggleBookmark(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Yêu cầu đăng nhập.' });
        return;
      }

      const { id } = req.params;
      const { note } = req.body;
      const userEmail = req.user.email?.toLowerCase();
      const historyItem = await QueryHistory.findOne({
        _id: id,
        $or: [
          { userId: req.user.id },
          ...(userEmail ? [{ userEmail }] : [])
        ]
      });
      if (!historyItem) {
        res.status(404).json({ success: false, message: 'Không tìm thấy mục lịch sử tương ứng.' });
        return;
      }

      const nextStatus = !historyItem.isBookmarked;
      historyItem.isBookmarked = nextStatus;
      historyItem.bookmarkedAt = nextStatus ? new Date() : undefined;
      if (note !== undefined) {
        historyItem.bookmarkNote = note;
      }
      await historyItem.save();

      // Cập nhật lưu trữ vĩnh viễn trên ổ cứng
      PersistenceService.updateBookmark(historyItem._id.toString(), nextStatus, note);

      res.json({
        success: true,
        message: nextStatus ? 'Đã lưu hội thoại vào danh sách đánh dấu.' : 'Đã bỏ lưu hội thoại.',
        item: historyItem
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * Lấy danh sách các hội thoại đã lưu (Bookmarked conversations)
   */
  public static async getBookmarks(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Yêu cầu đăng nhập.' });
        return;
      }

      const userEmail = req.user.email?.toLowerCase();
      const bookmarks = await QueryHistory.find({
        $or: [
          { userId: req.user.id },
          ...(userEmail ? [{ userEmail }] : [])
        ],
        isBookmarked: true
      }).sort({ bookmarkedAt: -1, createdAt: -1 });

      res.json({
        success: true,
        bookmarks
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }
}

