{{- define "zenit.connections" -}}
- name: CH_HOST
  value: warehouse
- name: NEO4J_URI
  value: bolt://neo4j:7687
- name: NEO4J_PASSWORD
  valueFrom:
    secretKeyRef: {name: graph-access, key: password}
{{- end }}
