# Performance

Na automação V4, a doação mista levou 0,536 s e consultar e confirmar o voucher levou 0,486 s. São durações locais, sem participantes. As metas de 60 s e 10 s precisam de cronometragem com participantes e dispositivos reais.

A aplicação mantém renderização no servidor, CSS local e JavaScript progressivo. A home reserva as dimensões da foto principal. A doação tenta compactar fotos grandes no navegador, preservando o limite de 1 MB no servidor e no Storage. Recursos privados continuam sem cache.

Lighthouse e a latência de Auth e PostgreSQL no preview ainda precisam de medição. O check local mede a correção dos fluxos e do build.
