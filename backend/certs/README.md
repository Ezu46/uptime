# Сертификат GigaChat

`russian_trusted_root_ca.crt` — публичный корневой сертификат НУЦ, скачанный
с https://gu-st.ru/content/lending/russian_trusted_root_ca_pem.crt по ссылке
из https://developers.sber.ru/docs/ru/gigachat/certificates .

Он подключается через UPTIME_AI_CA_FILE только к TLS-контексту приложения.
Системное хранилище сертификатов не изменяется. Проверка TLS включена.
