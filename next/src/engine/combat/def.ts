// 옛 코드의 `const X = { … }`를 엔진 조립이 미리 만든 빈 객체 X에 그대로 채운다 (getter · 메서드 모양 그대로)
export const def = <T extends object>(o: T, src: object): T => Object.defineProperties(o, Object.getOwnPropertyDescriptors(src));
