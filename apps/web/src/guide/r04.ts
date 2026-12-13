export const r04 = {
  P36: {
    goal: ['核对三地档案，排好恢复步骤，再设置校验盘。', 'Match the three sectors’ records, queue the recovery steps, and set the checksum.'],
    controls: ['每组点一份档案；点图上节点入队，用＋／－拨十位和个位，最后按「验证」。', 'Pick a record in each group. Click graph nodes to queue them, set both digits with +/−, then press Verify.'],
    pass: ['三份档案的字段全对，队列遵守箭头，校验和值相符。', 'Every archive field matches, the queue obeys the arrows, and the checksum is correct.'],
    concept: ['依赖就是先做一件事，后一步才可做。校验和把约定的数字相加，帮助查错。', 'A dependency means one step must happen before another. A checksum adds agreed values to catch mistakes.'],
    example: ['若图中 M→Q，先排 M；若要加的三项是 6、4、9，校验盘就设为 19。', 'If the arrow is M→Q, queue M first. If the three checksum values are 6, 4, and 9, set the dials to 19.'],
  },
  P37: {
    goal: ['翻动实际盘，让每行、每列的黑格分段符合线索。', 'Flip the live board until its black runs match every row and column clue.'],
    controls: ['在「实际翻转盘」点格，翻转本格和上下左右；「目标草图」只试排。最后按「验证」。', 'Click a tile on the Live board to flip it and its orthogonal neighbors. Use Target sketch to plan, then Verify.'],
    pass: ['实际盘的行列游程全部吻合才算过，草图不参与验证。', 'Every run must match on the live board. The sketch does not count.'],
    concept: ['游程是一串连续的黑格。行从左往右读，列从上往下读；不同黑段之间要隔白格。', 'A run is a stretch of consecutive black tiles. Read rows left to right and columns top to bottom, with white between runs.'],
    example: ['若一行有七格，线索是 3·3，可以排成「黑黑黑白黑黑黑」。', 'For a seven-tile row with clue 3·3, black-black-black-white-black-black-black fits.'],
  },
  P38: {
    goal: ['把两路输入全部加工，按目标顺序输出，别超能量。', 'Process both input queues, release the target sequence in order, and stay within the energy budget.'],
    controls: ['点一条输入队列，再点「送入」；要输出时点对应加工路的「放行队首」，最后验证。', 'Select an input queue and press Feed. To send a packet to the output, press Release head on that lane, then Verify.'],
    pass: ['所有包都已放行，值和顺序逐项吻合，能量用量没超限。', 'All packets are released, their values and order match, and the energy cost stays within the limit.'],
    concept: ['先进先出就像排队。包加工后先等着，要点放行才输出；同一路不能跳过队首。', 'First in, first out works like a line. A processed packet waits until released, and nothing can skip the front of its lane.'],
    example: ['一条缓冲先收到 12，后收到 15；按两次「放行队首」，就依次输出 12、15。', 'If a buffer receives 12 and then 15, releasing its head twice outputs 12 and then 15.'],
  },
  P39: {
    goal: ['选门走到出口，同时顾好括号、徽标和寄存器。', 'Choose doors to reach the exit while keeping the brackets, badges, and register on track.'],
    controls: ['点有向门前先看最低位门锁；进门后看括号、徽标和寄存器的更新，到出口按「验证」。', 'Read the low-bit lock before choosing a directed door. After crossing, check the brackets, badges, and register. Verify at the exit.'],
    pass: ['到出口，括号配对且嵌套达标、徽标符合规则、寄存器等于目标值。', 'Reach the exit with balanced brackets at the required depth, a valid badge sequence, and the target register value.'],
    concept: ['状态机每走一步就更新记录。门锁看进门前的数，门上的运算过门后才发生。', 'A state machine updates its records at each step. The lock reads the old value; the door’s operation runs after you pass.'],
    example: ['假设另一台设备用四位：偶数门读到十进制 10，先放行，再执行加一，读数变 11。', 'On a different four-bit machine, an even lock admits decimal 10 first. The door then adds one, changing the reading to 11.'],
  },
  P40: {
    goal: ['分别验好四条证据，再把印记和签名拼成一帧。', 'Verify the four records separately, then assemble their stamps and signature into one frame.'],
    controls: ['每个分支选档并点「核验分支」；切到「组帧」，点印记排队、点签名键，最后验证。', 'Pick a record and press Verify branch in each tab. In Frame, click the stamps in order, choose a signature key, then Verify.'],
    pass: ['四个有效印记各用一次；队列遵守箭头，签名与当前队列相符。', 'Use each verified stamp once, obey the arrows, and match the signature to the current queue.'],
    concept: ['位置加权就是每位乘自己的权重。换了顺序，要重新相加再取余。', 'With position weights, each value is multiplied by its slot’s weight. Change the order and you must recalculate the sum and remainder.'],
    example: ['若两位权重是 2、4，印记数值为 11、13，加权和是 74，除以 16 余 10。', 'For two slots weighted 2 and 4, stamp values 11 and 13 give a weighted sum of 74 and a remainder of 10 modulo 16.'],
  },
} as const
