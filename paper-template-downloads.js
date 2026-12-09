(() => {
  'use strict';

  const templates = [
    '七级斜列阶梯', '九宫阶台', '双向交叠阶梯', '六层阶台', '双塔城堡',
    '角折钟塔', '三叠浪', '四塔重门城堡', '三尖塔教堂', '穹顶双塔教堂',
  ];
  const actions = document.querySelector('.file-downloads .workflow-actions');
  const menu = document.createElement('details');
  menu.className = 'template-downloads';
  menu.innerHTML = `<summary class="btn">下载成品图纸 PDF</summary>
    <fieldset><legend>选择图纸（可多选）</legend></fieldset>
    <button type="button" class="btn" disabled>下载所选</button>
    <p role="status" hidden></p>`;
  actions.append(menu);
  const list = menu.querySelector('fieldset');
  const button = menu.querySelector('button');
  const status = menu.querySelector('[role="status"]');
  const localFile = location.protocol === 'file:';

  const entries = templates.map((title) => {
    const row = document.createElement('label');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    const spec = document.createElement('small');
    spec.textContent = 'A4 · PDF';
    row.append(checkbox, document.createTextNode(title), spec);
    list.append(row);
    const name = title + '.pdf';
    return { title, name, checkbox, url: './templates/' + encodeURIComponent(name) };
  });
  const selected = () => entries.filter(({ checkbox }) => checkbox.checked);
  function updateButton() {
    const count = selected().length;
    button.disabled = list.disabled || count === 0;
    button.textContent = count ? `下载所选（${count}）` : '下载所选';
  }
  function message(value) {
    status.textContent = value;
    status.hidden = !value;
  }
  list.addEventListener('change', () => {
    message('');
    updateButton();
  });

  function download(url, name) {
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.hidden = true;
    menu.append(link);
    link.click();
    link.remove();
  }

  button.addEventListener('click', async () => {
    const files = selected();
    if (!files.length || list.disabled) return;
    if (localFile) {
      message('请通过网站或本地预览服务打开页面后下载图纸。');
      return;
    }
    list.disabled = true;
    updateButton();
    message('正在准备下载…');
    try {
      if (files.length === 1) {
        const [file] = files;
        await getPdf(file, 'HEAD');
        download(file.url, file.name);
      } else {
        const contents = await Promise.all(files.map(async (file) => ({
          name: file.name,
          data: new Uint8Array(await (await getPdf(file, 'GET')).arrayBuffer()),
        })));
        const url = URL.createObjectURL(makeZip(contents));
        download(url, '方寸生-成品图纸.zip');
        setTimeout(() => URL.revokeObjectURL(url), 30000);
      }
      message('');
    } catch (error) {
      message(error.message || '图纸暂时无法下载，请稍后重试。');
    } finally {
      list.disabled = false;
      updateButton();
    }
  });

  async function getPdf(file, method) {
    const response = await fetch(file.url, { method }).catch(() => null);
    if (!response?.ok || /^text\/html\b/i.test(response.headers.get('content-type') || '')) {
      throw new Error(`「${file.title}」暂时无法下载，请稍后重试。`);
    }
    return response;
  }

  // Store the original PDF bytes in a ZIP with UTF-8 filenames.
  function makeZip(files) {
    const local = [], central = [];
    const encoder = new TextEncoder();
    let offset = 0, directorySize = 0;
    const header = (size, signature) => {
      const view = new DataView(new ArrayBuffer(size));
      view.setUint32(0, signature, true);
      return view;
    };
    for (const { name, data } of files) {
      const bytes = encoder.encode(name);
      let crc = 0xffffffff;
      for (const byte of data) {
        crc ^= byte;
        for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
      }
      const entry = header(30, 0x04034b50);
      entry.setUint16(4, 20, true);
      entry.setUint16(6, 0x0800, true);
      entry.setUint16(12, 0x0021, true); // DOS date 1980-01-01.
      entry.setUint32(14, ~crc, true);
      entry.setUint32(18, data.length, true);
      entry.setUint32(22, data.length, true);
      entry.setUint16(26, bytes.length, true);
      local.push(entry.buffer, bytes, data);
      const index = header(46, 0x02014b50);
      index.setUint16(4, 20, true);
      new Uint8Array(index.buffer, 6, 26).set(new Uint8Array(entry.buffer, 4, 26));
      index.setUint32(42, offset, true);
      central.push(index.buffer, bytes);
      offset += entry.byteLength + bytes.length + data.length;
      directorySize += index.byteLength + bytes.length;
    }
    const end = header(22, 0x06054b50);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, directorySize, true);
    end.setUint32(16, offset, true);
    return new Blob([...local, ...central, end.buffer], { type: 'application/zip' });
  }
})();
