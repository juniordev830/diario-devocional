# Validação UTF-8 da restauração

Antes da prévia, o arquivo de backup deve ser legível e estar em UTF-8
válido. Aceitar caracteres acentuados e BOM inicial. Se houver erro de
leitura ou de codificação, informar a causa sem exibir a anotação, não
alterar os registros e limpar qualquer prévia do arquivo anterior.

Manter o limite atual de 5.000.000 bytes e as regras de versão, conteúdo
e mesclagem. O arquivo corrigido deve permitir a prévia e a recuperação
normal, somente após confirmação.
