import { ContentPage } from '../../components/ContentPage';

const questions = [
  [
    'O produto é consultoria jurídica?',
    'Não. É uma ferramenta de apoio. Valide documentos e decisões jurídicas com profissionais habilitados.',
  ],
  [
    'O Hexa pode enviar lances?',
    'Não. O Hexa é somente leitura no escopo atual e não opera portais.',
  ],
  [
    'Vocês prometem ganhar licitações?',
    'Não. Não há promessa de vitória, lucro, contrato ou resultado.',
  ],
  [
    'Quais fontes o Alerta de Licitações usa?',
    'O Portal Nacional de Contratações Públicas (PNCP), a fonte oficial da Lei 14.133. Confira sempre a fonte de origem.',
  ],
  ['Posso cancelar?', 'Sim. Não há fidelidade. Ao cancelar, novas cobranças deixam de ser feitas.'],
];

export const metadata = {
  title: 'Perguntas frequentes',
  description:
    'Respostas diretas sobre o Alerta de Licitações, o Hexa, fontes e os limites do LicitAI Pro.',
};
export default function FaqPage() {
  return (
    <ContentPage
      eyebrow="FAQ"
      title="Perguntas diretas, respostas honestas."
      intro="Se uma resposta depender do seu caso, a página dirá isso."
    >
      <div className="faq-list">
        {questions.map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </div>
    </ContentPage>
  );
}
