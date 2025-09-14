// flexMessage.js - LINE Flex Message Templates


const DOMAIN = process.env.DOMAIN || 'https://64194527d6b8.ngrok-free.app'; 

class FlexMessageBuilder {
    
  /**
   * สร้าง Flex Message สำหรับรายงานความคืบหน้าของระบบ
   * @param {object} reportData - ข้อมูลรายงาน
   * @returns {object} - Flex Message Object
   */
  static createSystemReportMessage(reportData) {
    const imageSection = this.createImageSection('📷 รูปภาพประกอบ', reportData.images);

    const bubble = {
      type: 'bubble',
      size: 'giga',
      header: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#3B82F6',
        paddingAll: '16px',
        contents: [
          { type: 'text', text: '📝 รายงานความคืบหน้า', color: '#FFFFFF', size: 'lg', weight: 'bold' }
        ],
      },
      body: {
        type: 'box',
        layout: 'vertical',
        paddingAll: '16px',
        contents: [
          { type: 'text', text: reportData.taskTitle || 'ไม่มีหัวข้อ', weight: 'bold', size: 'xl', wrap: true, color: '#1F2937' },
          {
            type: 'box',
            layout: 'vertical',
            margin: 'lg',
            spacing: 'sm',
            contents: [
              this.createDetailRow('📁 โปรเจค:', reportData.projectName || 'ไม่ระบุ'),
              this.createDetailRow('👤 ผู้รายงาน:', reportData.author || 'ไม่ระบุ'),
              this.createDetailRow('⏰ เวลาที่ใช้:', `${reportData.timeSpent || 0} ชม.`),
              this.createDetailRow('📅 วันที่:', new Date(reportData.createdAt).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' })),
            ],
          },
          { type: 'separator', margin: 'xl' },
          {
            type: 'box',
            layout: 'vertical',
            margin: 'lg',
            spacing: 'sm',
            contents: [
              { type: 'text', text: '📄 รายละเอียดงาน', weight: 'bold', size: 'md', color: '#1F2937' },
              { type: 'text', text: reportData.description || 'ไม่มีรายละเอียด', wrap: true, size: 'sm', color: '#4B5563' },
            ],
          },
          ...(imageSection ? [ { type: 'separator', margin: 'xl' }, imageSection ] : [])
        ],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        paddingAll: '8px',
        contents: [
          { type: 'text', text: `ID: ${reportData.id}`, color: '#9CA3AF', size: 'xs', align: 'center' }
        ],
      },
    };

    return { type: 'flex', altText: `📝 รายงานใหม่: ${reportData.taskTitle}`, contents: bubble };
  }

  /**
   * สร้าง Flex Message สำหรับรายงานปัญหาใหม่
   * @param {object} bugData - ข้อมูลของปัญหา
   * @returns {object} - Flex Message Object
   */
  static createBugReportMessage(bugData) {
    const severityMap = {
      high: { text: 'สูง', color: '#EF4444' },
      medium: { text: 'กลาง', color: '#F59E0B' },
      low: { text: 'ต่ำ', color: '#10B981' },
    };
    const currentSeverity = severityMap[bugData.severity] || { text: 'ไม่ระบุ', color: '#6B7280' };
    const imageSection = this.createImageSection('📷 รูปภาพปัญหา', bugData.images);

    const bubble = {
      type: 'bubble',
      size: 'giga',
      header: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: currentSeverity.color,
        paddingAll: '16px',
        contents: [
          { type: 'text', text: '🐛 รายงานปัญหาใหม่', color: '#FFFFFF', size: 'lg', weight: 'bold' }
        ],
      },
      body: {
        type: 'box',
        layout: 'vertical',
        paddingAll: '16px',
        spacing: 'lg',
        contents: [
          { type: 'text', text: bugData.title || 'ไม่มีหัวข้อ', weight: 'bold', size: 'xl', wrap: true, color: '#1F2937' },
          {
            type: 'box',
            layout: 'vertical',
            margin: 'lg',
            spacing: 'sm',
            contents: [
              this.createDetailRow('📁 โปรเจค:', bugData.projectName || 'ไม่ระบุ'),
              this.createDetailRow('👤 ผู้แจ้ง:', bugData.reporter || 'ไม่ระบุ'),
              this.createDetailRow('🔥 ความรุนแรง:', currentSeverity.text),
              this.createDetailRow('📅 วันที่:', new Date(bugData.createdAt).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' })),
            ],
          },
          { type: 'separator', margin: 'xl' },
          {
            type: 'box',
            layout: 'vertical',
            margin: 'lg',
            spacing: 'sm',
            contents: [
              { type: 'text', text: '📝 รายละเอียด', weight: 'bold', size: 'md', color: '#1F2937' },
              { type: 'text', text: bugData.description || 'ไม่มีรายละเอียด', wrap: true, size: 'sm', color: '#4B5563' },
            ],
          },
          ...(imageSection ? [ { type: 'separator', margin: 'xl' }, imageSection ] : [])
        ],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        paddingAll: '8px',
        contents: [
          { type: 'text', text: `ID: ${bugData.id}`, color: '#9CA3AF', size: 'xs', align: 'center' }
        ],
      },
    };

    return { type: 'flex', altText: `🐛 รายงานปัญหาใหม่: ${bugData.title}`, contents: bubble };
  }
  
  /**
   * [ปรับปรุงใหม่] สร้าง Flex Message สำหรับการแก้ไขปัญหา
   * @param {object} bugData - ข้อมูลของปัญหา
   * @returns {object} - Flex Message Object
   */
  static createBugSolutionMessage(bugData) {
    const imageBefore = (bugData.images && bugData.images.length > 0) ? bugData.images[0] : null;
    const imageAfter = (bugData.solutionImages && bugData.solutionImages.length > 0) ? bugData.solutionImages[0] : null;
    
    const imageResultContents = [];
    if (imageBefore) {
        imageResultContents.push(this.createResultImageBlock('ก่อน', `${DOMAIN}${imageBefore.url}`));
    }
    if (imageAfter) {
        imageResultContents.push(this.createResultImageBlock('หลัง', `${DOMAIN}${imageAfter.url}`));
    }

    const bubble = {
      type: 'bubble',
      size: 'giga',
      header: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#10B981',
        paddingAll: '16px',
        contents: [
          { type: 'text', text: '✔️ แก้ไขปัญหาเรียบร้อย', color: '#FFFFFF', size: 'lg', weight: 'bold' }
        ]
      },
      body: {
        type: 'box',
        layout: 'vertical',
        paddingAll: '16px',
        spacing: 'lg',
        contents: [
          { type: 'text', text: bugData.title || 'ไม่มีหัวข้อ', weight: 'bold', size: 'xl', wrap: true, color: '#1F2937' },
          {
            type: 'box',
            layout: 'vertical',
            margin: 'lg',
            spacing: 'md',
            contents: [
              this.createFlexDetailRow('📂', 'โปรเจค:', bugData.projectName || 'ไม่ระบุ'),
              this.createFlexAssigneeRow('👤 ', 'ผู้แก้ไข:', bugData.assignee || 'ไม่ระบุ', bugData.assigneeIcon || 'https://profile.line-scdn.net/0hZK9yTBasBWQUABT1h-57WmRQBg43cVx2amNCA3IECFErYEo3bDIdVyUCCQAgMxdiMWFJAiIFCFU2N15gQhYiZ0BLDBE1NjtIPm8YdFIDJlIsNiJZMBgLYGR8IhYtOSBTUBEkQ39GGgt5ShVVcyATZWZbLzpeRCVARldpMhEya-d7AnIyP2ZDACcIU1Gq/preview')
            ]
          },
          { type: 'separator', margin: 'xl' },
          {
            type: 'box',
            layout: 'vertical',
            margin: 'lg',
            spacing: 'sm',
            backgroundColor: '#F9FAFB',
            paddingAll: '12px',
            cornerRadius: 'md',
            contents: [
              { type: 'text', text: '📝 วิธีการแก้ไข', weight: 'bold', size: 'md', color: '#1F2937' },
              { type: 'text', text: bugData.solution || 'ไม่มีรายละเอียดการแก้ไข', wrap: true, size: 'sm', color: '#4B5563', margin: 'md' }
            ]
          },
          ...(imageResultContents.length > 0 ? [
            { type: 'separator', margin: 'xl' },
            {
              type: 'box',
              layout: 'vertical',
              spacing: 'md',
              contents: [
                { type: 'text', text: '✨ ผลลัพธ์', weight: 'bold', size: 'md', color: '#1F2937' },
                { type: 'box', layout: 'horizontal', spacing: 'md', margin: 'md', contents: imageResultContents }
              ]
            }
          ] : [])
        ]
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        paddingAll: '16px',
        spacing: 'md',
        contents: [
          { type: 'separator' },
          {
            type: 'box',
            layout: 'vertical',
            cornerRadius: 'md',
            backgroundColor: '#2563EB',
            paddingAll: '12px',
            action: {
              type: 'uri',
              label: 'ดูรายละเอียดเพิ่มเติม',
              uri: `${DOMAIN}/pm/report/bug/${bugData.id}`
            },
            contents: [
              { type: 'text', text: 'ดูรายละเอียดเพิ่มเติม ↗️', color: '#FFFFFF', weight: 'bold', align: 'center', size: 'sm' }
            ]
          },
          { type: 'text', text: `ID: ${bugData.id}`, color: '#9CA3AF', size: 'xs', align: 'center', margin: 'md' }
        ]
      }
    };
    return { type: 'flex', altText: `✅ แก้ไขปัญหา: ${bugData.title}`, contents: bubble };
  }
  
  /**
   * สร้าง Flex Message สำหรับการอัปเดตสถานะปัญหาทั่วไป
   * @param {object} bugData - ข้อมูลของปัญหา
   * @param {object} updateInfo - ข้อมูลการอัปเดต { changes: ['สถานะ: open → in-progress'] }
   * @returns {object} - Flex Message Object
   */
  static createBugUpdateMessage(bugData, updateInfo) {
    const statusMap = {
      open: { text: 'เปิด', color: '#6B7280' },
      'in-progress': { text: 'กำลังแก้ไข', color: '#3B82F6' },
      resolved: { text: 'แก้ไขแล้ว', color: '#10B981' },
      closed: { text: 'ปิด', color: '#1F2937' },
    };
    const currentStatus = statusMap[bugData.status] || { text: bugData.status, color: '#6B7280' };
    const changesText = updateInfo.changes.join('\n') || 'มีการอัปเดตข้อมูล';

    const bubble = {
      type: 'bubble',
      size: 'giga',
      header: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: currentStatus.color,
        paddingAll: '16px',
        contents: [{ type: 'text', text: '🔄 อัปเดตสถานะปัญหา', color: '#FFFFFF', size: 'lg', weight: 'bold' }],
      },
      body: {
        type: 'box',
        layout: 'vertical',
        paddingAll: '16px',
        spacing: 'lg',
        contents: [
          { type: 'text', text: bugData.title || 'ไม่มีหัวข้อ', weight: 'bold', size: 'xl', wrap: true, color: '#1F2937' },
          {
            type: 'box',
            layout: 'vertical',
            margin: 'lg',
            spacing: 'sm',
            contents: [
              this.createDetailRow('📁 โปรเจค:', bugData.projectName || 'ไม่ระบุ'),
              this.createDetailRow('👤 ผู้รับผิดชอบ:', bugData.assignee || 'ยังไม่กำหนด'),
              this.createDetailRow('🚦 สถานะปัจจุบัน:', currentStatus.text),
            ],
          },
          { type: 'separator', margin: 'xl' },
          {
            type: 'box',
            layout: 'vertical',
            margin: 'lg',
            spacing: 'sm',
            contents: [
              { type: 'text', text: '✨ รายการอัปเดต', weight: 'bold', size: 'md', color: '#1F2937' },
              { type: 'text', text: changesText, wrap: true, size: 'sm', color: '#4B5563' },
            ],
          },
        ],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        paddingAll: '8px',
        contents: [{ type: 'text', text: `ID: ${bugData.id}`, color: '#9CA3AF', size: 'xs', align: 'center' }],
      },
    };

    return { type: 'flex', altText: `🔄 อัปเดตปัญหา: ${bugData.title}`, contents: bubble };
  }

  /**
   * Helper function to create a key-value row
   */
  static createDetailRow(key, value) {
    return {
      type: 'box',
      layout: 'baseline',
      spacing: 'sm',
      contents: [
        { type: 'text', text: key, color: '#6B7280', size: 'sm', flex: 4 },
        { type: 'text', text: value, wrap: true, color: '#1F2937', size: 'sm', flex: 6 },
      ],
    };
  }
  
  /**
   * Helper function to create a key-value row with an icon
   */
  static createFlexDetailRow(icon, key, value) {
    return {
        type: 'box',
        layout: 'baseline',
        spacing: 'sm',
        contents: [
            { type: 'text', text: icon, color: '#6B7280', flex: 1, size: 'sm' },
            { type: 'text', text: key, color: '#6B7280', size: 'sm', flex: 4, weight: 'bold' },
            { type: 'text', text: value, wrap: true, color: '#1F2937', size: 'sm', flex: 6 }
        ]
    };
  }

  /**
   * Helper function to create a row for assignee with profile picture
   */
  static createFlexAssigneeRow(icon, key, name, iconUrl) {
    return {
        type: 'box',
        layout: 'horizontal',
        spacing: 'sm',
        alignItems: 'center',
        contents: [
            { type: 'text', text: icon, color: '#6B7280', flex: 1, size: 'sm' },
            { type: 'text', text: key, color: '#6B7280', size: 'sm', flex: 4, weight: 'bold' },
            {
                type: 'box',
                layout: 'horizontal',
                flex: 6,
                spacing: 'sm',
                alignItems: 'center',
                contents: [
                    { type: 'image', url: iconUrl, aspectMode: 'cover', size: '20px', flex: 0 },
                    { type: 'text', text: name, wrap: true, color: '#1F2937', size: 'sm' }
                ]
            }
        ]
    };
  }
  
  /**
   * Helper function to create an image block for before/after comparison
   */
  static createResultImageBlock(label, imageUrl) {
    return {
        type: 'box',
        layout: 'vertical',
        contents: [
            { type: 'text', text: label, size: 'xs', color: '#6B7280', align: 'center', weight: 'bold' },
            {
                type: 'box',
                layout: 'vertical',
                backgroundColor: '#E5E7EB',
                cornerRadius: 'md',
                paddingAll: '2px',
                margin: 'sm',
                contents: [
                    { type: 'image', url: imageUrl, size: 'full', aspectMode: 'cover', aspectRatio: '1:1', backgroundColor: '#F3F4F6' }
                ]
            }
        ]
    };
  }

  /**
   * Helper function to create a section with a title and image previews
   */
  static createImageSection(title, images) {
    if (!DOMAIN || !images || !Array.isArray(images) || images.length === 0) {
        if (!DOMAIN) console.warn('DOMAIN is not configured in .env. Skipping image section.');
        return null;
    }

    const imageComponents = images.slice(0, 5).map(img => ({
      type: 'image',
      url: `${DOMAIN}${img.url}`,
      size: 'md',
      aspectMode: 'cover',
      aspectRatio: '1:1',
      backgroundColor: '#F3F4F6'
    }));

    return {
      type: 'box',
      layout: 'vertical',
      spacing: 'sm',
      contents: [
        { type: 'text', text: title, weight: 'bold', size: 'md', color: '#1F2937' },
        {
          type: 'box',
          layout: 'horizontal',
          spacing: 'sm',
          contents: imageComponents,
        }
      ]
    };
  }
}

module.exports = FlexMessageBuilder;