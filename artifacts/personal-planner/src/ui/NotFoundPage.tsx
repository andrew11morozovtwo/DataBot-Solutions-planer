import { Link } from 'wouter';
import { Compass } from 'lucide-react';

export function NotFoundPage() {
  return (
    <section className="card pad rise" style={{ textAlign: 'center', marginTop: 24 }} data-testid="page-not-found">
      <Compass size={32} color="var(--link)" aria-hidden="true" />
      <h1 className="page-title" style={{ fontSize: 26 }}>Такой страницы нет</h1>
      <p className="page-lead" style={{ margin: '8px auto 20px' }}>Похоже, адрес ведёт в пустоту. Вернёмся к сегодняшнему дню.</p>
      <Link href="/" className="btn btn-cta" style={{ textDecoration: 'none' }} data-testid="link-back-home">На главную</Link>
    </section>
  );
}
