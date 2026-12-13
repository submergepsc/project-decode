export const r04 = {
  P36: {
    goal: ['三座站同时失联。找回可信档案，给 ZERO 排一份复线计划。', 'Three stations went silent at once. Find the trusted records and plan how ZERO can bring the links back up.'],
    controls: ['对照原档，每区点一份记录。点节点排队，若提示「排得太早」，点「撤销末项」重排。用＋／－拨好校验盘再验证。', 'Match one record per sector to the originals. Click nodes to queue them. If a step is too early, use Undo last to reorder. Set the checksum dials with +/− and verify.'],
    pass: ['三份档案逐项吻合，七步都按箭头排好。校验和＝通道号＋左右总线容量之和＋钟差秒数。', 'Match every field and queue all seven steps in dependency order. The checksum adds the channel number, both bus capacities and the clock offset in seconds.'],
    concept: ['数据库查询用 AND 联合筛选：同一行得满足全部条件，合计相等不代表记录相同。恢复顺序靠图论里的拓扑排序：每个节点都得等它的前置步骤完成。', 'In a database query, AND requires every condition to hold in the same row. Equal totals can hide different records. Graph theory supplies the next step: a topological order puts each task after all its prerequisites.'],
    example: ['货单写着北仓 2 箱、南仓 7 箱。另一张写着 5 箱和 4 箱，合计也有 9 箱，分仓就对不上了。若两仓都要先清点，谁先都行，但得等两边报完才能发车。', 'A manifest lists 2 crates north and 7 south. A slip showing 5 and 4 also totals 9, but the depots disagree. Either depot can count first. The truck must wait for both reports.'],
  },
  P37: {
    goal: ['数织机丢了底图，只剩行列刻痕。把黑白格翻回能让机器运转的图案。', 'The loom lost its pattern. Only the row and column marks survived. Flip the tiles to get it running again.'],
    controls: ['可先填满「目标草图」看是否可达。回到「实际翻转盘」，虚线标出差异；点一格连同上下左右一起翻，再验证。', 'Fill in Target sketch to check reachability if you like. On the Live board, dotted edges mark differences. Click a tile to flip it and its horizontal and vertical neighbors, then verify.'],
    pass: ['只验实际盘。行从左往右、列从上往下，每段黑格的长度和次序都要吻合，段间至少隔一个白格。', 'Only the live board counts. Read rows left to right and columns top to bottom. Match the black runs in length and order, with at least one white tile between them.'],
    concept: ['数据压缩里的游程编码用长度记连续块，这台机器只留下黑段。二元域上的线性代数能解释可达性：每个十字是一张掩码，按位异或叠加，重叠处翻两次就抵消。', 'Run-length encoding compresses repeated symbols into counts. The loom saved only black runs. For reachability, think of linear algebra over two values: each cross is a mask. XOR adds the masks, so two flips of the same tile cancel.'],
    example: ['七格织带「黑黑黑白黑黑白」留下 3·2。若相邻两枚开关各翻一次，两格都先被自己翻一次，又被邻居翻一次，最后都回到原色。', 'A strip ■■■□■■□ leaves the clue 3·2. Press two adjacent switches once each. Each of those tiles flips once on its own press and once on its neighbor’s, so both return to their starting colors.'],
  },
  P38: {
    goal: ['工厂断电，备用电源只剩 10 点。调度两条加工线，按接收端指定的顺序送出六个包。', 'The factory is on backup power. You have 10 energy to route six packets through two lines in the order the receiver needs.'],
    controls: ['选输入，再点 U 或 V 的「送入」。看缓冲里的新值，点「放行队首」才会输出。对照 ✓／× 调整，送完验证。', 'Select an input and click Feed on U or V. Check the new value in the buffer. Release head sends it out. Watch for ✓ or × and verify after all six leave.'],
    pass: ['六包全部放行，输出逐个对上目标，耗能不超过 10 点。不必省到最低。', 'Release all six packets, matching each output slot. Spend at most 10 energy. You don’t need the cheapest schedule.'],
    concept: ['计算机组成原理讲三位运算：加法逢八回绕，异或只翻转掩码中为 1 的位。网络交换机还会遇到队首阻塞：同队后包不能越过前包，另一队却能先发。', 'Computer architecture explains the three-bit math: addition wraps at eight and XOR flips only bits marked 1 in the mask. Network switches face head-of-line blocking. A later packet cannot pass the front packet, but another queue can send first.'],
    example: ['试验线把 7 加 3，三位只留 2。若左边加工完的队列是 [5, 2]，右边是 [7]，要先发 7 可以换到右边；要先发 2 却会被 5 挡住。', 'On a test line, 7 plus 3 wraps to 2 in three bits. Suppose the processed queues are [5, 2] on the left and [7] on the right. You can send 7 first by switching lines, but 5 blocks 2.'],
  },
  P39: {
    goal: ['隧道尽头的闸门拒绝放行。另选一条单向通路，让沿途留下的三道记录都通过检查。', 'The gate at the end of the tunnel won’t open. Find a path through the one-way doors that passes all three checks.'],
    controls: ['看门锁和当前最低位，点能通行的门。过门后读两条符号流和新寄存器值，留意峰值与 B 计数，到 E 验证。', 'Check the lock against the current low bit. Click an open door, then read both symbol streams and the updated register. Watch the peak and B count. Verify at E.'],
    pass: ['抵达 E，括号配平且峰值至少 2；恰有三个 B，不相邻且以 B 结尾；寄存器为 011。', 'Reach E with balanced brackets nested at least two deep, exactly three nonadjacent Bs with B last, and a register reading of 011.'],
    concept: ['编译原理里，语法分析器用栈记住没闭合的左括号，只有一种括号时只数深度就够。徽标则用有限自动机，记住 B 的个数和上一枚是否为 B。门锁另读寄存器。', 'In compiler design, a parser can stack unmatched opening brackets. With one bracket type, depth alone suffices for pairing. A finite automaton tracks the B count and whether the last badge was B. Door locks read a separate register.'],
    example: ['读到「)(」时，左右括号数量相等，但第一步就要从空栈取走一个左括号，已经失败。换成「()()」，栈能清空两次，最高却只到一层。', 'In “)(” the counts match, but the first symbol tries to pop an empty stack. In “()()” the stack empties twice, yet it never grows more than one level deep.'],
  },
  P40: {
    goal: ['ZERO 的审计帧缺了四枚印记。逐路核对位对、调度、钟差和路线，拼回整帧。', 'Four stamps are missing from the ZERO audit frame. Check the bit pair, dispatch, clock and route to rebuild it.'],
    controls: ['各页选档点「核验分支」，看回执；换档要重验。到「组帧」点印记入队，点槽位可取下。选签名再验证。', 'Pick a record in each tab and click Verify branch. Read the receipt and recheck if you switch records. In Frame, click a stamp to queue it or a slot to remove it. Pick a signature and verify.'],
    pass: ['四枚有效印记各用一次，箭头起点在前。把印记值乘各自槽位的权重，求和后除以 16，余数作签名。', 'Use each verified stamp once, with arrow tails first. Multiply each stamp value by its slot weight, sum the products and take the remainder modulo 16 as the signature.'],
    concept: ['数据库按有效期查版本，要先统一时钟，再按含起点、不含终点的窗口找记录。通信协议里的校验位负责查传输差错，这里的「签名」能发现部分错序，不能证明是谁发的。', 'Temporal database queries need a common clock. A version includes its start time but excludes its end. Protocol checksums detect transmission errors. This “signature” catches some ordering errors, but it cannot authenticate the sender.'],
    example: ['试验台 09:00 换版。快 5 秒的表显示 09:00:04，实际还差一秒。另取印记 2、7，权重 1、3：2＋7×3＝23，余 7；对调后余 13，即 D。', 'A test bench switches versions at 09:00. A clock five seconds fast reads 09:00:04 when the switch is still a second away. For stamps 2 and 7 with weights 1 and 3, 2 + 7 × 3 = 23, or 7 modulo 16. Swap them and the remainder is 13, hex D.'],
  },
} as const
