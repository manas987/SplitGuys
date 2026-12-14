/** Live sync: each user listens on their own channel; the server pings it with a data-less event. */
export const channelFor = (userId: string) => `user:${userId}`;
export const REALTIME_EVENT = "changed";
