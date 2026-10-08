package br.com.movia.motoristas.internal;

import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

interface Motoristas extends JpaRepository<Motorista, UUID> {
}
