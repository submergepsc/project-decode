import type { Device } from '../device'
import type { Issue, StoryId } from './rules'

type Brief = Pick<Device, 'title' | 'difficulty' | 'goal' | 'rules' | 'hints' | 'archive'>
export const briefs = {
  P04: {
    title: ['逻辑门禁', 'Logic Interlock'],
    difficulty: 'D2',
    goal: ['为信号门禁送入三个合法电平。', 'Supply three valid signal levels to the access interlock.'],
    rules: [
      ['A、B 送入 XOR：两路恰好一个为 1 时输出 1。', 'A and B feed XOR. It outputs 1 when exactly one line is high.'],
      ['XOR 的输出与 C 送入 AND：两路都为 1 才放行。', 'The XOR output and C feed AND. Both must be high to grant access.'],
      ['放行后按「XOR 输出、C」的顺序记录门禁两位。三个开关并不直接组成门禁码。', 'When access is granted, log the XOR output followed by C. The three switches are not the bank code.'],
    ],
    hints: [
      ['从右端的「放行」回看电路。', 'Trace backward from the access signal.'],
      ['AND 门的两个输入都必须为 1。', 'Both AND inputs must be 1.'],
      ['其中一个输入就是 C。', 'One of those inputs is C.'],
      ['另一个输入是 A 与 B 的 XOR；它不等同于 OR。', 'The other is A XOR B, which is not the same as OR.'],
      ['A、B 一个开、一个关，两种顺序都可以。', 'Set one of A and B high and the other low. Either order works.'],
      ['一组可用电平：A=1、B=0、C=1。', 'One valid setting is A=1, B=0, C=1.'],
    ],
    archive: ['门禁线路档案：按 XOR 输出、C 的顺序记录 = 11。', 'Interlock record: XOR output followed by C = 11.'],
  },
  P08: {
    title: ['断裂通信', 'Broken Transmission'],
    difficulty: 'D3',
    goal: ['将乱序片段放回发送顺序，恢复中继帧。', 'Put the fragments back in send order to recover the relay frame.'],
    rules: [
      ['每片的 SEQ 是起始字节偏移，不是片段编号；第一个字节从 0 开始。', 'SEQ is a byte offset, not a fragment number. The first byte is at offset 0.'],
      ['后一片的 SEQ 必须等于前一片的 SEQ 加上前一片的字节数。无空隙，不重叠。', 'The next SEQ must equal the previous SEQ plus its byte count. No gaps or overlap.'],
      ['总长 11 个 ASCII 字节。有效帧格式为 RLY:XXXX/04，XXXX 是供主控使用的四字符净荷。', 'The frame is 11 ASCII bytes: RLY:XXXX/04. XXXX is the four-character payload used by main control.'],
    ],
    hints: [
      ['忽略片段标签 K-xx，只看 SEQ 和长度。', 'Ignore the K-xx labels. Look at SEQ and length.'],
      ['先选 SEQ=0 的片，它占用开头两个位置。', 'Start with SEQ=0. It occupies the first two offsets.'],
      ['所以下一片的 SEQ 是 2，不是 1；这片只有一个字节。', 'So the next SEQ is 2, not 1. That fragment is only one byte.'],
      ['开头应该拼出 RLY:，斜杠应落在偏移 8。', 'The start should read RLY:. The slash belongs at offset 8.'],
      ['五片按 0、2、3、6、8 将连续覆盖 11 个字节。', 'Offsets 0, 2, 3, 6, and 8 tile all 11 bytes.'],
      ['依次放入 K-76、K-35、K-63、K-42、K-19，得到 RLY:7H2K/04。', 'Dock K-76, K-35, K-63, K-42, K-19 to recover RLY:7H2K/04.'],
    ],
    archive: ['中继帧 RLY:7H2K/04 已恢复。协议净荷 = 7H2K。', 'Relay frame RLY:7H2K/04 recovered. Payload = 7H2K.'],
  },
  P12: {
    title: ['档案关联', 'Archive Join'],
    difficulty: 'D2',
    goal: ['查清故障接收机在事件时刻使用的档案索引。', 'Find the archive index in use by the faulty receiver at the incident time.'],
    rules: [
      ['先用接收机 ID 查端口，再在维护表中找同端口的记录。', 'Find the port for the receiver ID, then match that port in the maintenance log.'],
      ['生效区间左闭右开：包含开始时间，不包含结束时间。', 'Time windows include their start and exclude their end.'],
      ['最后按维护记录的索引 ID 核对档案，不要把端口号当索引。', 'Match the archive by the log’s index ID. A port number is not an index.'],
    ],
    hints: [
      ['先阅读顶部的故障标签。', 'Read the incident tag above the tables.'],
      ['RX-04 的端口是 P07。', 'RX-04 maps to port P07.'],
      ['其他端口的记录即使覆盖同一时刻，也不属于这台接收机。', 'A different port is not a match, even when its time window overlaps.'],
      ['事件发生在两个窗口的交界：06:40。', 'The event sits on a boundary: 06:40.'],
      ['M-26 在 06:40 已结束；M-35 刚开始。', 'M-26 has ended at 06:40, while M-35 has just started.'],
      ['在三列表中选 RX-04、M-35、A-19。档案槽号为 3→1→4→2。', 'Select RX-04, M-35, and A-19. Its slot order is 3→1→4→2.'],
    ],
    archive: ['档案索引 A-19 核对通过。槽位从左向右为 3 → 1 → 4 → 2。', 'Archive index A-19 verified. The slots read 3 → 1 → 4 → 2 from left to right.'],
  },
  P15: {
    title: ['恢复主控', 'Restore Main Control'],
    difficulty: 'D4',
    goal: ['结合四份已恢复档案，向主控发送一帧可用的重启指令。', 'Combine four recovered records to send a valid reboot frame to main control.'],
    rules: [
      ['选择与入口档案完全一致的通道名，再用逻辑门禁档案的两位选择电路组。', 'Match the channel to the entry record and set the circuit bank to the two logged interlock bits.'],
      ['用虚拟终端指令中的跳转决定从索引表哪端读取。gg 移至首行，G 移至尾行；V 开始选择，"+y 导出。只看 V 前后的跳转。', 'The virtual command sets your read direction. gg goes to the first line, G to the last, V selects, and "+y exports. Follow the jumps on either side of V.'],
      ['给净荷字符从左向右编号 1–4。在档案索引里按读取方向走一遍，依次取出对应净荷字符。', 'Number the payload characters 1–4 from left to right. Follow the archive index in the chosen direction, taking the payload character in each named slot.'],
    ],
    hints: [
      ['入口档案不是 P01 的谜题名称。找档案里原样保留的通道 ID。', 'The entry record is not the P01 puzzle title. Find its literal channel ID.'],
      ['选 R01-ENTRY，电路组取 XOR 后接 C 的两位。', 'Choose R01-ENTRY. The bank bits are the XOR output followed by C.'],
      ['指令先 gg、后 G；所以索引从左到右。', 'The command jumps with gg first and G second, so read the index left to right.'],
      ['净荷只有 7H2K。不包含 RLY: 和 /04。', 'Only 7H2K is the payload. RLY: and /04 are not part of it.'],
      ['索引的第一个槽是 3，因此第一字节取净荷第 3 字符 2；依此类推。', 'The first slot in the index is 3, so start with payload character 3: 2. Apply the same rule to the rest.'],
      ['选择 R01-ENTRY / 11 / 首→尾，按 3、1、4、2 取槽，得到 27KH。', 'Select R01-ENTRY / 11 / head→tail, then slots 3, 1, 4, 2 to make 27KH.'],
    ],
    archive: ['主控已接受重启指令。R01 本地通信恢复；异常源仍处于记录之外。', 'Main control accepted the reboot frame. Local R01 communications are restored; the anomaly lies beyond the current log.'],
  },
} as const satisfies Record<StoryId, Brief>

export const issueCopy = {
  incomplete: ['还有项目未填写。', 'Complete the remaining selections.'],
  gate: ['门禁没有放行。让进入 AND 的两条线都为 1。', 'The interlock is still closed. Both lines feeding AND must be 1.'],
  packet: ['片段记录有误，检查重复、长度和帧格式。', 'Check the fragments for repeats and verify the frame length and format.'],
  sequence: ['字节偏移不连续。按 0 起步，用每片长度找到下一片。', 'The byte offsets are not continuous. Start at 0 and use each length to find the next fragment.'],
  device: ['所选记录与事件接收机的端口不匹配。', 'The selected log does not match the incident receiver’s port.'],
  window: ['记录没有覆盖事件时刻。开始时刻算在内，结束时刻不算。', 'The time window misses the incident. Include the start and exclude the end.'],
  index: ['档案索引与维护记录未对上。', 'The archive index does not match the maintenance log.'],
  entry: ['主控不识别该通道，检查入口档案。', 'Main control does not recognize that channel. Check the entry record.'],
  bank: ['电路组不匹配。按门禁档案的原顺序读取两位。', 'The circuit bank does not match. Read the two interlock bits in the recorded order.'],
  direction: ['读取方向不匹配。比对虚拟命令的前后跳转。', 'The read direction does not match. Compare the two virtual jumps.'],
  restore: ['重启帧顺序未通过。按索引槽号从净荷取字符。', 'The reboot frame is out of order. Take payload characters in the indexed slot order.'],
} as const satisfies Record<Issue, readonly [string, string]>
