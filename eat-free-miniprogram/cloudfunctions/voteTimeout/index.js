// cloudfunctions/voteTimeout/index.js
// 投票超时自动结束 - 定时触发器云函数
const cloud = require('wx-server-sdk');

cloud.init({
    env: cloud.DYNAMIC_CURRENT_ENV
});

const db = cloud.database();
const _ = db.command;

/**
 * 统计投票结果
 */
function calculateVoteResult(room) {
    const votes = room.votes || {};
    const voteCount = {};

    // 初始化所有菜单项的票数为 0
    (room.menu?.items || []).forEach(item => {
        voteCount[item.id] = { id: item.id, name: item.name, count: 0 };
    });

    // 统计每个选项的票数
    Object.values(votes).forEach(userVotes => {
        (userVotes || []).forEach(itemId => {
            if (voteCount[itemId]) {
                voteCount[itemId].count++;
            }
        });
    });

    // 按票数排序
    return Object.values(voteCount).sort((a, b) => b.count - a.count);
}

/**
 * 定时触发器入口
 * 检查所有超时的投票房间，自动结束投票
 */
exports.main = async (event, context) => {
    console.log('[voteTimeout] Trigger fired at:', new Date().toISOString());

    try {
        const now = Date.now();

        // 查找所有状态为 VOTING 的房间
        const roomsRes = await db.collection('rooms')
            .where({
                status: 'VOTING'
            })
            .limit(100)
            .get();

        const rooms = roomsRes.data;
        console.log('[voteTimeout] Found VOTING rooms:', rooms.length);

        let processedCount = 0;

        for (const room of rooms) {
            const voteConfig = room.voteConfig || {};
            const startTime = voteConfig.startTime || 0;
            const timeLimit = (voteConfig.timeLimit || 60) * 1000; // 转换为毫秒

            // 检查是否超时
            if (startTime > 0 && now - startTime > timeLimit) {
                console.log('[voteTimeout] Room', room._id, 'vote timeout, auto ending...');

                // 计算投票结果
                const voteResult = calculateVoteResult(room);

                // 更新房间状态
                await db.collection('rooms').doc(room._id).update({
                    data: {
                        status: 'VOTE_RESULT',
                        voteResult: voteResult,
                        updated_at: db.serverDate()
                    }
                });

                processedCount++;
                console.log('[voteTimeout] Room', room._id, 'vote ended with result:', voteResult.slice(0, 3));
            }
        }

        return {
            success: true,
            message: `Processed ${processedCount} timed-out voting rooms`
        };

    } catch (err) {
        console.error('[voteTimeout] Error:', err);
        return {
            success: false,
            error: err.message
        };
    }
};
