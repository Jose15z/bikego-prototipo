package com.bikego.web.dto;

/** Parámetros públicos de negocio que la interfaz muestra sin duplicarlos en el cliente. */
public record ConfigDto(int radioInicialMetros, int radioMaximoMetros, int bateriaMinima,
                        int tarifaBase, int tarifaMinuto, int recargoLargo, int bloqueoPagoMinutos,
                        long iotTimeoutMs, int intentosDesbloqueo) { }
