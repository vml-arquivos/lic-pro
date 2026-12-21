'use client';

import { useRef, useState } from 'react';
import { api, errorText, send } from '../../../lib/api';
import {
  LADO_MAXIMO,
  LIMITE_FOTO_BYTES,
  base64DoDataUrl,
  bytesDoBase64,
  medidasReduzidas,
  urlDaFoto,
  type FotoSite,
} from './fotos-lib';

function lerComoDataUrl(arquivo: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(String(leitor.result));
    leitor.onerror = () => reject(new Error('Não foi possível ler o arquivo.'));
    leitor.readAsDataURL(arquivo);
  });
}

function carregarImagem(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('O arquivo não é uma foto válida.'));
    img.src = dataUrl;
  });
}

/**
 * Prepara a foto para o envio: fotos grandes são reduzidas (lado maior de 2000 px, JPEG) no
 * próprio navegador, para caber no limite de 3 MB sem a pessoa precisar editar antes.
 */
async function prepararFoto(
  arquivo: File,
): Promise<{ dados: string; largura: number; altura: number }> {
  if (!/^image\/(jpeg|png|webp)$/.test(arquivo.type)) {
    throw new Error('Envie uma foto em JPG, PNG ou WebP.');
  }
  const original = await lerComoDataUrl(arquivo);
  const img = await carregarImagem(original);
  const medidas = medidasReduzidas(img.naturalWidth, img.naturalHeight);
  const precisaReduzir =
    arquivo.size > LIMITE_FOTO_BYTES || Math.max(img.naturalWidth, img.naturalHeight) > LADO_MAXIMO;
  if (!precisaReduzir) {
    return {
      dados: base64DoDataUrl(original),
      largura: img.naturalWidth,
      altura: img.naturalHeight,
    };
  }
  const canvas = document.createElement('canvas');
  canvas.width = medidas.largura;
  canvas.height = medidas.altura;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Não foi possível reduzir a foto neste navegador.');
  ctx.drawImage(img, 0, 0, medidas.largura, medidas.altura);
  for (const qualidade of [0.86, 0.75, 0.6]) {
    const dados = base64DoDataUrl(canvas.toDataURL('image/jpeg', qualidade));
    if (bytesDoBase64(dados) <= LIMITE_FOTO_BYTES) {
      return { dados, largura: medidas.largura, altura: medidas.altura };
    }
  }
  throw new Error('A foto continua grande demais mesmo reduzida. Use uma foto menor.');
}

/** Envia uma foto para a biblioteca do site e devolve o registro salvo. */
export async function enviarFoto(arquivo: File, textoAlternativo = ''): Promise<FotoSite> {
  const preparada = await prepararFoto(arquivo);
  const nome = arquivo.name.slice(0, 160) || 'foto';
  const resposta = await send<{ foto: FotoSite }>('POST', '/admin/site/midia', {
    nome,
    texto_alternativo: textoAlternativo.slice(0, 240),
    largura: preparada.largura,
    altura: preparada.altura,
    dados: preparada.dados,
  });
  return resposta.foto;
}

/** Botão "Enviar foto" (abre o seletor de arquivos do aparelho). */
export function BotaoEnviarFoto({
  onEnviada,
  rotulo = 'Enviar foto',
}: Readonly<{ onEnviada: (foto: FotoSite) => void; rotulo?: string }>) {
  const campo = useRef<HTMLInputElement>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function escolher(event: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = event.target.files?.[0];
    event.target.value = '';
    if (!arquivo) return;
    setOcupado(true);
    setErro(null);
    try {
      onEnviada(await enviarFoto(arquivo));
    } catch (cause) {
      setErro(errorText(cause));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <span className="sa-enviar">
      <input
        ref={campo}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={(event) => void escolher(event)}
      />
      <button
        type="button"
        className="ui-btn ui-btn-small"
        disabled={ocupado}
        onClick={() => campo.current?.click()}
      >
        {ocupado ? 'Enviando…' : rotulo}
      </button>
      {erro ? (
        <span className="sa-erro" role="alert">
          {erro}
        </span>
      ) : null}
    </span>
  );
}

/**
 * Campo de foto: mostra a foto escolhida, troca por outra da biblioteca ou por uma nova enviada
 * na hora, e tira a foto.
 */
export function SeletorDeFoto({
  rotulo,
  valor,
  onChange,
  dica,
}: Readonly<{
  rotulo: string;
  valor: string | null;
  onChange: (id: string | null) => void;
  dica?: string;
}>) {
  const [aberto, setAberto] = useState(false);
  const [fotos, setFotos] = useState<FotoSite[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  async function abrir() {
    setAberto(true);
    setErro(null);
    try {
      const resposta = await api<{ fotos: FotoSite[] }>('/admin/site/midia');
      setFotos(resposta.fotos);
    } catch (cause) {
      setErro(errorText(cause));
    }
  }

  return (
    <div className="sa-foto-campo">
      <span className="sa-rotulo">{rotulo}</span>
      <div className="sa-foto-linha">
        <div className="sa-foto-previa">
          {valor ? <img src={urlDaFoto(valor)} alt="" /> : <span>Sem foto</span>}
        </div>
        <div className="sa-foto-acoes">
          <button
            type="button"
            className="ui-btn ui-btn-ghost ui-btn-small"
            onClick={() => (aberto ? setAberto(false) : void abrir())}
          >
            {aberto ? 'Fechar biblioteca' : 'Escolher da biblioteca'}
          </button>
          <BotaoEnviarFoto
            rotulo="Enviar nova"
            onEnviada={(foto) => {
              onChange(foto.id);
              setFotos((atuais) => (atuais ? [foto, ...atuais] : atuais));
            }}
          />
          {valor ? (
            <button
              type="button"
              className="ui-btn ui-btn-ghost ui-btn-small"
              onClick={() => onChange(null)}
            >
              Tirar foto
            </button>
          ) : null}
        </div>
      </div>
      {dica ? <small className="sa-dica">{dica}</small> : null}
      {aberto ? (
        <div className="sa-biblioteca">
          {erro ? <span className="sa-erro">{erro}</span> : null}
          {fotos === null && !erro ? <span className="sa-dica">Carregando fotos…</span> : null}
          {fotos && fotos.length === 0 ? (
            <span className="sa-dica">Nenhuma foto ainda. Use “Enviar nova”.</span>
          ) : null}
          {fotos?.length ? (
            <ul className="sa-galeria sa-galeria-mini">
              {fotos.map((foto) => (
                <li key={foto.id}>
                  <button
                    type="button"
                    className={`sa-galeria-escolha${foto.id === valor ? ' is-escolhida' : ''}`}
                    onClick={() => {
                      onChange(foto.id);
                      setAberto(false);
                    }}
                    title={foto.nome}
                  >
                    <img
                      src={urlDaFoto(foto.id)}
                      alt={foto.texto_alternativo || foto.nome}
                      loading="lazy"
                    />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
