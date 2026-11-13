import 'server-only';
import { server } from '@/lib/db';

export interface PostCard { slug: string; title: string; excerpt: string; cover_url: string | null; author: string; published_at: string; updated_at: string }
export interface Post extends PostCard { body_html: string }
export const posts = (): Promise<PostCard[]> => server<PostCard[]>('blog_list').catch(() => []);
export const post = (slug: string): Promise<Post | null> => (/^[a-z0-9][a-z0-9-]{1,119}$/.test(slug) ? server<Post | null>('blog_get', { slug }).catch(() => null) : Promise.resolve(null));
export const postDate = (d: string) => new Date(d).toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'America/Toronto' });
