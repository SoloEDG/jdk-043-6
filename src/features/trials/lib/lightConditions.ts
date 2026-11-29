import type { LightCondition } from '@/shared/types';

/**
 * 固定评测场景：同一扇窗在三种入射方向下的观感。
 * 傍晚背光采用低高度、低强度的余晖，专门暴露主图案消失的风险。
 */
export const LIGHT_CONDITIONS: LightCondition[] = [
  {
    id: 'day-front',
    name: '日间 · 正面柔光',
    period: 'day',
    light: { azimuth: 92, elevation: 62, intensity: .95, room: 'studio' },
    note: '高位正面光，窗色最接近玻璃本色',
  },
  {
    id: 'afternoon-slant',
    name: '午后 · 斜向侧照',
    period: 'afternoon',
    light: { azimuth: 228, elevation: 34, intensity: .82, room: 'chapel' },
    note: '低角度斜射，投影被拉长，色差被放大',
  },
  {
    id: 'dusk-back',
    name: '傍晚 · 背光余晖',
    period: 'dusk',
    light: { azimuth: 312, elevation: 12, intensity: .38, room: 'atrium' },
    note: '贴地背光，透光不足时主图案会没入暗影',
  },
];
