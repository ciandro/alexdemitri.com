import { notFound } from 'next/navigation';
import { collections, type Collection } from '@/lib/gallery';
import Gallery from '../Gallery';

export default async function CategoryPage({ params }: { params: Promise<{ category: string }> }) {
  const { category } = await params;
  if (category === 'all' || !Object.hasOwn(collections, category)) notFound();
  return <Gallery key={category} collection={category as Collection} />;
}
