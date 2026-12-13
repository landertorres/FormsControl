# Gestão AAmaR — versão STATUS SGC

## O que mudou
- Importa exclusivamente a aba `Dashboard_dados`.
- Usa `MINISTÉRIO`, `REGIÃO`, `DISTRITO`, `CLUBE/SOCIEDADE`, `CARGO`, `STATUS` e `MOTIVO`.
- STATUS aceitos: `LIBERADO`, `PENDENTE` e `RECUSADO`.
- Dashboard calcula os totais por ministério a partir dos clubes importados.
- Administrador pode alterar o STATUS diretamente na tabela Cadastro.
- Uma nova importação substitui todos os clubes e também descarta alterações manuais anteriores.

## Atualização do Supabase
1. Faça backup dos dados existentes, se houver.
2. Abra Supabase > SQL Editor > New query.
3. Abra `supabase-schema.sql`, copie todo o conteúdo e cole no SQL Editor.
4. Clique em Run. O script adiciona os campos necessários às tabelas existentes e mantém o perfil de administrador já cadastrado.
5. Não compartilhe sua senha nem chave secreta. A chave pública `sb_publishable` fica no `config.js`.

## Importar a planilha
A planilha precisa conter a aba `Dashboard_dados` com os cabeçalhos:
`MINISTÉRIO`, `REGIÃO`, `DISTRITO`, `CLUBE/SOCIEDADE`, `CARGO`, `STATUS`, `MOTIVO`.

O campo STATUS deve indicar LIBERADO, PENDENTE ou RECUSADO. Valores em branco ou não reconhecidos são importados como PENDENTE. Linhas sem clube, região ou ministério são ignoradas.

## Alterar STATUS manualmente
Entre pela engrenagem com a conta administradora. Na aba Cadastro, o campo STATUS aparece como uma lista de seleção. Ao escolher outro valor, a alteração é salva no Supabase e o Dashboard é recalculado.

## Publicar
Envie os arquivos `index.html`, `style.css`, `config.js`, `app.js` e `supabase-schema.sql` para a raiz do repositório GitHub, substituindo os anteriores. Preserve o `config.js` com os dados do seu projeto.
