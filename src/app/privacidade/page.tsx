import Image from "next/image";
import Link from "next/link";
import { env } from "@/lib/env";

export const metadata = { title: "Privacidade e exclusão de dados" };

// Página exigida pela Meta, TikTok e Google para aprovar o app nas redes sociais.
export default function Privacidade() {
  return (
    <div className="legal">
      <Link href="/">
        <Image src="/logo.png" alt="ConsorIA" width={128} height={36} />
      </Link>
      <h1>Privacidade e exclusão de dados</h1>
      <p>
        A ConsorIA é uma central de marketing para consultores de consórcio. Esta página explica quais dados usamos e como pedir a exclusão.
      </p>
      <h2>Dados que coletamos</h2>
      <ul>
        <li>Dados do consultor: nome, e-mail, cidade, WhatsApp e preferências de conteúdo.</li>
        <li>Contas de redes sociais conectadas pelo próprio consultor (Instagram, Facebook, TikTok e YouTube): identificador da conta, nome e tokens de acesso, guardados criptografados.</li>
        <li>Métricas públicas das publicações feitas pela plataforma (alcance, curtidas e comentários).</li>
        <li>Contatos enviados por visitantes na página “Simule seu consórcio”: nome, WhatsApp e interesse.</li>
        <li>Imagem e voz do consultor para o avatar digital, somente com consentimento registrado.</li>
      </ul>
      <h2>Para que usamos</h2>
      <p>Para planejar, criar e publicar conteúdo em nome do consultor, medir resultados e organizar os contatos recebidos. Não vendemos dados.</p>
      <h2>Como excluir seus dados</h2>
      <p>
        O consultor pode desconectar qualquer rede social em “Redes sociais”, o que apaga os tokens na hora. Para excluir a conta e todos os dados,
        envie um pedido ao administrador da plataforma pelo e-mail informado no seu convite. Visitantes que deixaram contato podem pedir a exclusão ao
        consultor ou ao administrador. Os pedidos são atendidos em até 15 dias.
      </p>
      <h2>Contato</h2>
      <p>Endereço da plataforma: {env.appUrl}</p>
    </div>
  );
}
