// Khung tĩnh của màn cài đặt (không chứa chữ do người dùng nhập).
export const SETTINGS_HTML = `<div class="shell su-scope">
    <header>
      <div class="eyebrow">ĐẤU TRƯỜNG CON QUAY</div>
      <h1>Cài đặt</h1>
      <p class="hint">Điều chỉnh luật quà, vật phẩm trên sàn và độ giật khi va chạm. Thay đổi chỉ có hiệu lực sau khi bấm Lưu.</p>
    </header>

    <section class="card su-group" aria-labelledby="rulesTitle">
      <h2 id="rulesTitle">Quà → hiệu ứng</h2>
      <p class="section-note">Mỗi luật chọn kiểu khớp và 1–3 hiệu ứng. Để trống ô tối đa nghĩa là không giới hạn.</p>
      <div id="rules" class="rules"></div>
      <div class="actions">
        <button type="button" id="addRule">Thêm luật</button>
        <button type="button" id="restoreDefaults" class="secondary">Khôi phục mặc định</button>
      </div>
    </section>

    <section class="card su-group" aria-labelledby="actionRulesTitle">
      <h2 id="actionRulesTitle">Tương tác khác → hiệu ứng</h2>
      <p class="section-note">Follow, chia sẻ, thả tim, bình luận kích hoạt hiệu ứng. Mỗi luật có thời gian chờ riêng cho từng người.</p>
      <div id="actionRules"></div>
    </section>

    <section class="card su-group" aria-labelledby="itemsTitle">
      <h2 id="itemsTitle">Vật phẩm</h2>
      <label class="toggle" for="itemsEnabled">
        <input id="itemsEnabled" type="checkbox">
        <span>Bật vật phẩm trên sàn</span>
      </label>
      <div class="fields">
        <label class="field" for="itemsSpawnEverySec">
          <span>Xuất hiện mỗi N giây (3–60)</span>
          <input id="itemsSpawnEverySec" type="number" min="3" max="60" step="1" inputmode="numeric">
        </label>
        <label class="field" for="itemsMaxOnField">
          <span>Tối đa trên sàn (0–6)</span>
          <input id="itemsMaxOnField" type="number" min="0" max="6" step="1" inputmode="numeric">
        </label>
      </div>
    </section>

    <section class="card su-group" aria-labelledby="punchTitle">
      <h2 id="punchTitle">Va chạm</h2>
      <label class="field" for="punch">
        <span>Độ giật khi va chạm (0.5–2)</span>
      </label>
      <div class="punch-wrap">
        <input id="punch" type="range" min="0.5" max="2" step="0.05" value="1">
        <output id="punchValue" for="punch">1.00</output>
      </div>
    </section>

    <div class="savebar">
      <button type="button" id="save" class="primary su-btn su-btn--primary">Lưu</button>
      <p id="status" class="status" role="status" aria-live="polite">Đang tải cài đặt...</p>
    </div>
    <ul id="errorList" class="error-list" aria-live="polite" hidden></ul>
  </div>`;
