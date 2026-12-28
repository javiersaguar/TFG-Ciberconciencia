{{- define "scale.check" -}}
{{- if not (hasPrefix "e53-" .Release.Namespace) -}}
{{- fail "Usa un espacio exclusivo e53-*" -}}
{{- end -}}
{{- $req := .Values.resources.requests -}}
{{- $lim := .Values.resources.limits -}}
{{- range $key, $unit := dict "cpu" "m" "memory" "Mi" -}}
{{- $r := index $req $key -}}
{{- $l := index $lim $key -}}
{{- $factor := ternary 1000 1024 (eq $key "cpu") -}}
{{- $request := mul (int (regexFind "^[0-9]+" $r)) (ternary 1 $factor (hasSuffix $unit $r)) -}}
{{- $limit := mul (int (regexFind "^[0-9]+" $l)) (ternary 1 $factor (hasSuffix $unit $l)) -}}
{{- if gt $request $limit -}}{{ fail (printf "Solicitud de %s mayor que el límite" $key) }}{{- end -}}
{{- end -}}
{{- if gt (int .Values.replicas) (int .Values.partitions) -}}
{{- fail "Las réplicas no pueden superar las particiones de entrada" -}}
{{- end -}}
{{- $max := int (default .Values.partitions .Values.keda.maxReplicas) -}}
{{- if and .Values.keda.enabled (gt $max (int .Values.partitions)) -}}
{{- fail "El máximo de KEDA no puede superar las particiones de entrada" -}}
{{- end -}}
{{- if and .Values.keda.enabled (ge (int .Values.replicas) $max) -}}
{{- fail "KEDA necesita margen entre el mínimo y el máximo" -}}
{{- end -}}
{{- if and .Values.smoke .Values.keda.enabled (or (ne (int .Values.replicas) 1) (lt (int .Values.keda.lagThreshold) 48)) -}}
{{- fail "La comprobación de KEDA usa un lector y umbral de al menos 48" -}}
{{- end -}}
{{- end -}}

{{- define "scale.broker" -}}redpanda.{{ .Release.Namespace }}.svc.cluster.local:29092{{- end -}}
{{- define "scale.image" -}}zenit-e53/detector:f48c890{{- end -}}
