{{- define "zenit.task" -}}
spec:
  automountServiceAccountToken: false
  enableServiceLinks: false
  restartPolicy: Never
  containers:
    - name: {{ .name }}
      image: {{ .image | quote }}
      imagePullPolicy: Never
      args: {{ .args | toJson }}
      {{- if eq .name "dagster" }}
      env:
        {{- include "zenit.connections" . | nindent 8 }}
      {{- end }}
      resources:
        requests: {cpu: 200m, memory: 256Mi}
        limits: {cpu: "2", memory: 2Gi}
      volumeMounts:
        - {name: tasks, mountPath: /app/tasks, readOnly: true}
        {{- if eq .name "emit" }}
        - {name: windows, mountPath: /windows, readOnly: true}
        {{- end }}
  volumes:
    - name: tasks
      configMap: {name: tasks}
    {{- if eq .name "emit" }}
    - name: windows
      hostPath: {path: /zenit-input, type: Directory}
    {{- end }}
{{- end }}
