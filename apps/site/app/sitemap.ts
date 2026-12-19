import type { MetadataRoute } from 'next';
import { POSTS } from '../lib/blog';

const paths = [
  '',
  '/como-funciona',
  '/recursos',
  '/para-quem-e',
  '/planos',
  '/blog',
  '/faq',
  '/sobre',
  '/contato',
  '/termos',
  '/contrato',
  '/privacidade',
] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.SITE_URL ?? 'http://localhost:3100';
  const origin = base.replace(/\/$/, '');
  const pages: MetadataRoute.Sitemap = paths.map((path) => ({
    url: `${origin}${path}`,
    lastModified: new Date(),
    changeFrequency: path === '' || path === '/blog' ? 'weekly' : 'monthly',
    priority: path === '' ? 1 : 0.7,
  }));
  const posts: MetadataRoute.Sitemap = POSTS.map((post) => ({
    url: `${origin}/blog/${post.slug}`,
    lastModified: new Date(`${post.atualizado ?? post.publicado}T12:00:00Z`),
    changeFrequency: 'monthly',
    priority: 0.6,
  }));
  return [...pages, ...posts];
}
