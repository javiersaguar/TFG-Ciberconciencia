"""Selecciona la interfaz de Windows antes de iniciar la sesión D2."""
import ipaddress
import socket
import sys
import subprocess
from pathlib import Path


def main():
    addresses = [a for a in socket.gethostbyname_ex(socket.gethostname())[2]
                 if ipaddress.ip_address(a).is_private and not ipaddress.ip_address(a).is_link_local
                 and not ipaddress.ip_address(a).is_loopback]
    print("Ciberconciencia · Demo Lab\n")
    print("0   Solo este equipo")
    for n, addr in enumerate(addresses, 1):
        print(f"{n}   {addr}")
    print("\nPara el móvil, elige la IP de tu Wi-Fi de confianza. HTTP local sin cifrar.")
    print("Mantén esta consola abierta. Ctrl+C detiene el mando y caducan los enlaces.\n")
    while True:
        choice = input("Interfaz [0]: ").strip() or "0"
        if choice in [str(i) for i in range(len(addresses)+1)]:
            break
    args = ["--lan", addresses[int(choice)-1]] if choice != "0" else []
    try:
        code = subprocess.call([sys.executable, str(Path(__file__).with_name("server.py")), "--open", *args])
        if code:
            input("No se pudo iniciar el mando. Revisa la dirección y el puerto. Pulsa Intro.")
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
